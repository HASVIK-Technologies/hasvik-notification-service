import {
  Injectable,
  BadRequestException,
  Logger,
} from '@nestjs/common';

import { MongoService } from '@hasvik-technologies/shared-services/mongo';

import {
  PushDeviceSchema,
  PushInboxSchema,
} from '@hasvik-technologies/shared-services/mongo/schemas/push.schema';

import type { MongoModels } from '../mongo/mongo.models';

import { isObjectIdOrHexString } from 'mongoose';

import {
  App,
  getApps,
  initializeApp,
  cert,
} from 'firebase-admin/app';

import { getMessaging } from 'firebase-admin/messaging';

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  private readonly PAGE_SIZE = 20;
  private readonly MAX_PAGE = 1000;
  private readonly MAX_BATCH_SIZE = 500;
  private readonly FIREBASE_APP_NAME = 'hasvik-push';

  constructor(
    private readonly mongo: MongoService<MongoModels>,
  ) {}

  private get connection() {
    return this.mongo.models.notificationLog.db;
  }

  private get devices() {
    return this.connection.model(
      'PushDevice',
      PushDeviceSchema,
    );
  }

  private get inbox() {
    return this.connection.model(
      'PushInbox',
      PushInboxSchema,
    );
  }

  /**
   * Validate tenant and user identity.
   */
  scope(tenantId: string, userId: string) {
    if (
      !isObjectIdOrHexString(tenantId) ||
      !isObjectIdOrHexString(userId)
    ) {
      throw new BadRequestException('Invalid identity');
    }

    return {
      tenantId,
      userId,
    };
  }

  /**
   * Validate FCM token and device identifier.
   */
  private validateDevice(
    token: string,
    deviceId: string,
  ): void {
    if (
      typeof token !== 'string' ||
      token.length < 20 ||
      token.length > 4096
    ) {
      throw new BadRequestException('Invalid FCM token');
    }

    if (
      typeof deviceId !== 'string' ||
      !deviceId.trim() ||
      deviceId.length > 128
    ) {
      throw new BadRequestException('Invalid device ID');
    }
  }

  /**
   * Register or update a device for push notifications.
   */
  async register(
    tenantId: string,
    userId: string,
    token: string,
    deviceId: string,
  ) {
    const scope = this.scope(tenantId, userId);

    this.validateDevice(token, deviceId);

    // Deactivate previous tokens for the same device.
    await this.devices.updateMany(
      {
        ...scope,
        deviceId,
        token: {
          $ne: token,
        },
      },
      {
        $set: {
          active: false,
        },
      },
    );

    // Register or update the current token.
    await this.devices.updateOne(
      {
        token,
      },
      {
        $set: {
          ...scope,
          deviceId,
          active: true,
        },
      },
      {
        upsert: true,
      },
    );

    return {
      ok: true,
    };
  }

  /**
   * Deactivate a registered device.
   */
  async remove(
    tenantId: string,
    userId: string,
    deviceId: string,
  ) {
    const scope = this.scope(tenantId, userId);

    if (
      typeof deviceId !== 'string' ||
      !deviceId.trim() ||
      deviceId.length > 128
    ) {
      throw new BadRequestException('Invalid device ID');
    }

    await this.devices.updateMany(
      {
        ...scope,
        deviceId,
      },
      {
        $set: {
          active: false,
        },
      },
    );

    return {
      ok: true,
    };
  }

  /**
   * Get paginated notifications and unread count.
   */
  async list(
    tenantId: string,
    userId: string,
    page: number = 1,
  ) {
    const scope = this.scope(tenantId, userId);

    const currentPage = Math.max(
      1,
      Math.min(
        this.MAX_PAGE,
        Math.floor(Number(page) || 1),
      ),
    );

    const skip = (currentPage - 1) * this.PAGE_SIZE;

    const [items, unread] = await Promise.all([
      this.inbox
        .find(scope)
        .sort({
          createdAt: -1,
          _id: -1,
        })
        .skip(skip)
        .limit(this.PAGE_SIZE)
        .lean()
        .exec(),

      this.inbox
        .countDocuments({
          ...scope,
          isRead: false,
        })
        .exec(),
    ]);

    return {
      items,
      unread,
    };
  }

  /**
   * Mark a single notification or all notifications as read.
   *
   * If ID is provided, mark a single notification as read.
   * If ID is not provided, mark all notifications as read.
   */
  async read(
    tenantId: string,
    userId: string,
    id?: string,
  ) {
    const scope = this.scope(tenantId, userId);

    if (
      id !== undefined &&
      !isObjectIdOrHexString(id)
    ) {
      throw new BadRequestException(
        'Invalid notification ID',
      );
    }

    await this.inbox.updateMany(
      {
        ...scope,
        ...(id ? { _id: id } : {}),
        isRead: false,
      },
      {
        $set: {
          isRead: true,
          readAt: new Date(),
        },
      },
    );

    return {
      ok: true,
    };
  }

  /**
   * Initialize Firebase Admin SDK.
   * Reuse the existing Firebase application if available.
   */
  private getFirebaseApp(): App {
    const existingApp = getApps().find(
      (app) => app.name === this.FIREBASE_APP_NAME,
    );

    if (existingApp) {
      return existingApp;
    }

    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY;

    if (!projectId || !clientEmail || !privateKey) {
      throw new Error(
        'Firebase configuration is missing',
      );
    }

    return initializeApp(
      {
        credential: cert({
          projectId,
          clientEmail,
          privateKey: privateKey.replace(/\\n/g, '\n'),
        }),
      },
      this.FIREBASE_APP_NAME,
    );
  }

  /**
   * Check whether an FCM registration token is invalid.
   */
  private isInvalidToken(code?: string): boolean {
    return (
      code ===
        'messaging/registration-token-not-registered' ||
      code === 'messaging/invalid-registration-token'
    );
  }

  /**
   * Store notification in the inbox and deliver it
   * to all active registered devices.
   */
  async deliver(
    tenantId: string,
    userId: string,
    notificationId: string,
    title: string,
    body: string,
    actionUrl: string,
  ): Promise<'inbox-only' | 'firebase-accepted'> {
    const scope = this.scope(tenantId, userId);

    // Store notification in the user's inbox.
    await this.inbox.updateOne(
      {
        ...scope,
        notificationId,
      },
      {
        $setOnInsert: {
          ...scope,
          notificationId,
          title,
          body,
          actionUrl,
          isRead: false,
        },
      },
      {
        upsert: true,
      },
    );

    // Fetch all active registered devices.
    const devices = await this.devices
      .find({
        ...scope,
        active: true,
      })
      .select('token')
      .lean()
      .exec();

    // Notification remains available in the inbox.
    if (!devices.length) {
      return 'inbox-only';
    }

    const firebaseApp = this.getFirebaseApp();
    const messaging = getMessaging(firebaseApp);

    let retryRequired = false;
    let successCount = 0;

    // Firebase supports a maximum of 500 tokens per multicast.
    for (
      let i = 0;
      i < devices.length;
      i += this.MAX_BATCH_SIZE
    ) {
      const chunk = devices.slice(
        i,
        i + this.MAX_BATCH_SIZE,
      );

      const result = await messaging.sendEachForMulticast({
        tokens: chunk.map((device) =>
          String(device.token),
        ),

        data: {
          notificationId: String(notificationId),
          title: 'HASVIK CRM',
          body: 'You have a new notification',
          actionUrl: '/follow-ups',
        },
      });

      successCount += result.successCount;

      for (let j = 0; j < result.responses.length; j++) {
        const response = result.responses[j];

        if (response.success) {
          continue;
        }

        const errorCode = response.error?.code;

        this.logger.error(`Firebase push failed: ${errorCode} - ${response.error?.message}`,);

        if (this.isInvalidToken(errorCode)) {
          // Deactivate expired or invalid FCM tokens.
          await this.devices.updateOne(
            {
              ...scope,
              token: chunk[j].token,
            },
            {
              $set: {
                active: false,
              },
            },
          );

          continue;
        }

        retryRequired = true;

        this.logger.warn(
          `Push delivery failed. Notification: ${notificationId}, Error: ${errorCode}`,
        );
      }
    }

    if (retryRequired) {
      throw new Error('Push delivery incomplete');
    }

    if (successCount === 0) {
      return 'inbox-only';
    }

    return 'firebase-accepted';
  }
}