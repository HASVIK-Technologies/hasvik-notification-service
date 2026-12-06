import { Controller, Post, UseGuards, HttpCode } from '@nestjs/common';
import { CronAuthGuard } from '@hasvik-technologies/shared-services/auth/cron-auth';
import { DeliveryWorker } from './worker';
@Controller('v1/cron') @UseGuards(CronAuthGuard)
export class WorkerController {constructor(private readonly worker:DeliveryWorker){} @Post('delivery') @HttpCode(200) async run(){if((process.env.NOTIFICATION_WORKER_MODE??(process.env.VERCEL?'HTTP':'CRON'))!=='HTTP')return {ok:true,skipped:true};await this.worker.tick(true);return {ok:true};}}
