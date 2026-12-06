import { NotificationProcessor } from './notification-processor.service';
import { Injectable, Logger, OnModuleDestroy, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CronJob } from 'cron';
import { SchedulerRegistry } from '@nestjs/schedule';

@Injectable()
export class DeliveryWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(DeliveryWorker.name);
  private static readonly cronJobName = 'notification-delivery-worker';
  private busy = false;
  constructor(
    private readonly processor: NotificationProcessor,
    private readonly config: ConfigService,
    private readonly schedulerRegistry: SchedulerRegistry,
  ) {}
  onApplicationBootstrap() {
    if (this.config.get<string>('NOTIFICATION_WORKER_ENABLED', 'true') === 'false') return;

    if (this.config.get('NOTIFICATION_WORKER_MODE', process.env.VERCEL ? 'HTTP' : 'CRON') !== 'CRON') return;
    const cronExpression = this.config.get<string>('NOTIFICATION_WORKER_CRON', '0 */2 * * * *');
    const job = CronJob.from({
      cronTime: cronExpression,
      onTick: () => this.tick(),
      waitForCompletion: true,
      name: DeliveryWorker.cronJobName,
    });

    this.schedulerRegistry.addCronJob(DeliveryWorker.cronJobName, job);
    job.start();
    void this.tick();
  }
  onModuleDestroy() {
    if (this.schedulerRegistry.doesExist('cron', DeliveryWorker.cronJobName)) {
      this.schedulerRegistry.deleteCronJob(DeliveryWorker.cronJobName);
    }
  }
  async tick(throwOnError = false) {
    if(this.config.get('NOTIFICATION_WORKER_ENABLED','true')==='false') return;
    const deadline=Date.now()+15000;
    this.logger.log('Processing notification delivery');
    if (this.busy) return;
    if (this.config.get<string>('NOTIFICATION_DELIVERY_ENABLED') !== 'true') {
      this.logger.warn('Notification delivery is disabled; due notifications remain queued');
      return;
    }

    this.busy = true;
    try {
      const batchMax = this.getPositiveIntegerConfig('NOTIFICATION_BATCH_MAX', 100);
      for (let n = 0; n < batchMax && Date.now()<deadline; n++) {
        if (!(await this.processor.processNext())) break;
      }
    } catch (e) {
      this.logger.error('Worker tick failed', e instanceof Error ? e.stack : String(e));
      if(throwOnError) throw e;
    } finally {
      this.busy = false;
    }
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
