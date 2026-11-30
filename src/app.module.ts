import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { MongoModule } from '@hasvik-technologies/shared-services/mongo';
import { MongoModels } from './mongo/mongo.models';
import { NotificationModule } from './notification.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: process.env.STAGE === 'local' ? ['.env.local', '.env'] : ['.env'] }),
    ScheduleModule.forRoot(),
    MongoModule.forRootAsync<MongoModels>({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.get<string>('MONGO_URI'),
        models: (connection) => new MongoModels(connection),
        autoConnect: true,
        autoDisconnect: true,
        initializeModels: true,
      }),
    }),
    NotificationModule,
  ],
})
export class AppModule {}
