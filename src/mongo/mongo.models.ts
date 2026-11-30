import type { Connection, Model } from 'mongoose';
import { NotificationLogSchema, NotificationTemplateSchema } from './schemas';
import type { NotificationLog, NotificationTemplate } from './interfaces';

export class MongoModels {
  readonly notificationLog: Model<NotificationLog>;
  readonly notificationTemplate: Model<NotificationTemplate>;

  constructor(connection: Connection) {
    this.notificationLog =
      connection.models.NotificationLog ??
      connection.model<NotificationLog>('NotificationLog', NotificationLogSchema);
    this.notificationTemplate =
      connection.models.NotificationTemplate ??
      connection.model<NotificationTemplate>('NotificationTemplate', NotificationTemplateSchema);
  }
}
