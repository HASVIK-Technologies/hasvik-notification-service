import { Module } from '@nestjs/common';
import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';
import { NotificationProcessor } from './notification-processor.service';
import { DeliveryWorker } from './worker';
import { Msg91Provider } from './providers/msg91.provider';
import { SmtpEmailProvider } from './providers/email/smtp-email.provider';
import { NotificationProviderFactory } from './providers/notification-provider.factory';

@Module({
  controllers: [NotificationController],
  providers: [
    NotificationService,
    DeliveryWorker,
    NotificationProcessor,
    Msg91Provider,
    SmtpEmailProvider,
    NotificationProviderFactory,
  ],
  exports: [NotificationService],
})
export class NotificationModule {}
