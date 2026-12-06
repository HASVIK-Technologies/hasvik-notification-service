import { NotificationChannel } from '@hasvik-technologies/shared-services/mongo';

export type NotificationProviderName = 'msg91' | 'gupshup' | 'twilio' | 'smtp' | 'firebase';

export const CHANNEL_PROVIDER_CONFIG: Record<NotificationChannel, string> = {
  [NotificationChannel.PUSH]: 'NOTIFICATION_PUSH_PROVIDER',
  [NotificationChannel.EMAIL]: 'NOTIFICATION_EMAIL_PROVIDER',
  [NotificationChannel.SMS]: 'NOTIFICATION_SMS_PROVIDER',
  [NotificationChannel.WHATSAPP]: 'NOTIFICATION_WHATSAPP_PROVIDER',
};
