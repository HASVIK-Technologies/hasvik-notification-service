import { CronAuthGuard } from '@hasvik-technologies/shared-services/auth/cron-auth';
import { Module } from '@nestjs/common';
import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';
import { NotificationProcessor } from './notification-processor.service';
import { DeliveryWorker } from './worker';
import { Msg91Provider } from './providers/msg91.provider';
import { SmtpEmailProvider } from './providers/email/smtp-email.provider';
import { NotificationProviderFactory } from './providers/notification-provider.factory';

import { PushService } from './push/push.service';
import { PushController } from './push/push.controller';
import { WorkerController } from './worker.controller';
@Module({
  controllers: [NotificationController, PushController, WorkerController],
  providers: [CronAuthGuard,
    NotificationService,
    PushService,
    DeliveryWorker,
    NotificationProcessor,
    Msg91Provider,
    SmtpEmailProvider,
    NotificationProviderFactory,
  ],
  exports: [NotificationService],
})
export class NotificationModule {}
