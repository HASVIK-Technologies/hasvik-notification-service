import { Types } from 'mongoose';
import { NotificationDeliveryMode, NotificationCategory, NotificationChannel, type NotificationVariables } from '@hasvik-technologies/shared-services/mongo';
import { NotificationStatus } from '../enums';

export interface NotificationLog {
  _id: Types.ObjectId;

  tenantId?: Types.ObjectId;

  channel: NotificationChannel;

  category: NotificationCategory;

  recipient: string;

  templateCode: string;

  variables: NotificationVariables;

  status: NotificationStatus;

  provider: string;

  providerMessageId?: string | null;

  deliveryMode?: NotificationDeliveryMode;
  leaseToken?: string;
  attempts: number;

  scheduledAt: Date;

  processedAt?: Date | null;

  lastError?: string | null;

  idempotencyKey?: string | null;

  metadata: Record<string, unknown>;

  sourceService?: string;
  nextAttemptAt?: Date;
  leaseUntil?: Date | null;
  payloadHash?: string | null;

  createdAt?: Date;

  updatedAt?: Date;
}
