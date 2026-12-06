import { PushDeviceSchema, PushInboxSchema } from '@hasvik-technologies/shared-services/mongo/schemas/push.schema';
import type { Connection, Model } from 'mongoose';
import { NotificationLogSchema, NotificationTemplateSchema } from './schemas';
import type { NotificationLog, NotificationTemplate } from './interfaces';

export class MongoModels {
  readonly notificationLog: Model<NotificationLog>;
  readonly notificationTemplate: Model<NotificationTemplate>;

  constructor(connection: Connection) {
    if(!connection.models.PushDevice) connection.model('PushDevice',PushDeviceSchema);
    if(!connection.models.PushInbox) connection.model('PushInbox',PushInboxSchema);
    this.notificationLog =
      connection.models.NotificationLog ??
      connection.model<NotificationLog>('NotificationLog', NotificationLogSchema);
    this.notificationTemplate =
      connection.models.NotificationTemplate ??
      connection.model<NotificationTemplate>('NotificationTemplate', NotificationTemplateSchema);
  }
}
