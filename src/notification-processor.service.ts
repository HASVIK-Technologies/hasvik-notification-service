import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationProviderFactory } from './providers/notification-provider.factory';
import { MongoService } from '@hasvik-technologies/shared-services/mongo';
import type { MongoModels } from './mongo/mongo.models';
import { NotificationLog } from './mongo/interfaces';
import { NotificationChannel } from '@hasvik-technologies/shared-services/mongo';
import { NotificationStatus } from './mongo/enums';
import { loadEmailTemplate } from './providers/email/email-template-loader';

import { PushService } from './push/push.service';
interface DeliveryTemplate {
  code: string;
  subject?: string | null;
  body: string;
  layout?: string;
  providerTemplateId?: string | null;
  requiredVariables: string[];
}

import { randomUUID } from 'crypto';
@Injectable()
export class NotificationProcessor {
  private readonly logger = new Logger(NotificationProcessor.name);
  constructor(private readonly mongo: MongoService<MongoModels>, private readonly providers: NotificationProviderFactory, private readonly config: ConfigService, private readonly push: PushService) {}
  async processNext(id?: string): Promise<boolean> {
    if (this.config.get<string>('NOTIFICATION_DELIVERY_ENABLED') !== 'true') return false;
    const record = await this.claim(id);
    if (!record) return false;
    await this.process(record);
    return true;
  }
  private async claim(id?: string) {
        const now = new Date();
        const lease = new Date(
          now.getTime() + this.getPositiveIntegerConfig('NOTIFICATION_LEASE_MS', 120000),
        );

        const disabledChannels = Object.values(NotificationChannel).filter(channel =>
          this.config.get<string>(`CB_${channel.toUpperCase()}`)?.trim().toLowerCase() === 'true' || (channel===NotificationChannel.PUSH && this.config.get<string>('CB_PUSH')!=='false'));
        const filter = {
          channel: { $nin: disabledChannels },
          ...(id ? { _id: id } : {}),
          $or: [
            {
              status: NotificationStatus.QUEUED,
              $or: [{ nextAttemptAt: { $lte: now } }, { nextAttemptAt: null }],
            },
            {
              status: NotificationStatus.RETRY_PENDING,
              $or: [{ nextAttemptAt: { $lte: now } }, { nextAttemptAt: null }],
            },
            {
              status: NotificationStatus.PROCESSING,
              $or: [{ leaseUntil: { $lte: now } }, { leaseUntil: null }],
            },
          ],
        };

        return await this.mongo.models.notificationLog.findOneAndUpdate(
          filter,
          {
            $set: { status: NotificationStatus.PROCESSING, leaseUntil: lease, leaseToken: randomUUID() },
            $inc: { attempts: 1 },
          },
          { sort: { nextAttemptAt: 1 }, new: true },
        );
  }
  private async process(record: NotificationLog) {
    const heartbeat = setInterval(() => {
      void this.mongo.models.notificationLog.updateOne(
        { _id: record._id, status: NotificationStatus.PROCESSING, leaseToken: record.leaseToken },
        { $set: { leaseUntil: new Date(Date.now() + this.getPositiveIntegerConfig('NOTIFICATION_LEASE_MS', 120000)) } },
      ).catch(() => this.logger.warn('Lease renewal failed'));
    }, Math.max(1, Math.floor(this.getPositiveIntegerConfig('NOTIFICATION_LEASE_MS', 120000) / 3)));
    try {
      if (record.attempts > this.getPositiveIntegerConfig('NOTIFICATION_MAX_ATTEMPTS', 6)) {
        await this.mongo.models.notificationLog.updateOne(
          { _id: record._id, status: NotificationStatus.PROCESSING, leaseToken: record.leaseToken },
          { $set: { status: NotificationStatus.FAILED, lastError: 'Attempt limit exceeded', processedAt: new Date() }, $unset: { leaseUntil: 1, leaseToken: 1 } },
        );
        return;
      }
      const channel = record.channel as NotificationChannel;
      if (channel === NotificationChannel.PUSH) {
        const v=record.variables ?? {};
        const result=await this.push.deliver(String(record.tenantId),record.recipient,String(record._id),String(v.title??'CRM notification').slice(0,120),String(v.body??'New notification').slice(0,500),'/follow-ups');
        await this.mongo.models.notificationLog.updateOne({_id:record._id,status:NotificationStatus.PROCESSING,leaseToken:record.leaseToken},{$set:{status:NotificationStatus.ACCEPTED,provider:'firebase',providerMessageId:result,processedAt:new Date()},$unset:{leaseUntil:1,leaseToken:1}});return;
      }
      const template = await this.getTemplate(record, channel);
      const provider = this.providers.getProvider(channel);
      const result = await provider.send({
        channel,
        recipient: record.recipient,
        templateCode: template.code,
        subject: template.subject,
        body: template.body,
        layout: template.layout,
        providerTemplateId: template.providerTemplateId ?? undefined,
        requiredVariables: template.requiredVariables,
        variables: record.variables,
      });
      if (!result.accepted) throw new Error('Provider did not accept notification');
      await this.mongo.models.notificationLog.updateOne(
        { _id: record._id, status: NotificationStatus.PROCESSING, leaseToken: record.leaseToken },
        {
          $set: {
            status: NotificationStatus.ACCEPTED,
            provider: provider.name,
            providerMessageId: result.providerMessageId,
            processedAt: new Date(),
          },
          $unset: { leaseUntil: 1, leaseToken: 1 },
        },
      );
    } catch (e) {
      const attempts = record.attempts;
      const max = this.getPositiveIntegerConfig('NOTIFICATION_MAX_ATTEMPTS', 6);
      const delay = Math.min(
        3600000,
        this.getPositiveIntegerConfig('NOTIFICATION_RETRY_BASE_MS', 60000) *
          Math.pow(2, Math.max(0, attempts - 1)),
      );
      const failed = attempts >= max;
      await this.mongo.models.notificationLog.updateOne(
        { _id: record._id, status: NotificationStatus.PROCESSING, leaseToken: record.leaseToken },
        {
          $set: {
            status: failed ? NotificationStatus.FAILED : NotificationStatus.RETRY_PENDING,
            //lastError: e instanceof Error ? e.name : 'DeliveryError',
            lastError: e instanceof Error
            ? e.message
            : String(e),
            nextAttemptAt: new Date(Date.now() + delay),
            processedAt: new Date(),
          },
          $unset: { leaseUntil: 1, leaseToken: 1 },
        },
      );
      this.logger.warn(`Notification ${record._id} ${failed ? 'failed' : 'will retry'}`);
      this.logger.error(`Notification ${record._id} delivery failed`, e instanceof Error ? e.stack : String(e));
    } finally { clearInterval(heartbeat); }
  }

  private async getTemplate(
    record: NotificationLog,
    channel: NotificationChannel,
  ): Promise<DeliveryTemplate> {
    if (channel === NotificationChannel.EMAIL) {
      return loadEmailTemplate(record.templateCode);
    }

    const template = await this.mongo.models.notificationTemplate
      .findOne({
        code: record.templateCode.toUpperCase(),
        channel,
        isActive: true,
        $or: [{ tenantId: record.tenantId }, { tenantId: null }],
      })
      .sort({ tenantId: -1 })
      .lean();

    if (!template) {
      throw new Error('Active notification template not found: ' + record.templateCode);
    }

    return {
      code: template.code,
      subject: template.subject,
      body: template.body,
      providerTemplateId: template.providerTemplateId,
      requiredVariables: template.requiredVariables,
    };
  }

  private getPositiveIntegerConfig(name: string, defaultValue: number): number {
    const value = this.config.get<string>(name);
    if (value === undefined || value.trim() === '') return defaultValue;

    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      throw new Error(`${name} must be a positive integer`);
    }
    return parsed;
  }
}
