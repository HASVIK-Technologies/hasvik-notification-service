import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { InternalAuthGuard } from '../auth.guard';
import { PushService } from './push.service';
@Controller('v1/push') @UseGuards(InternalAuthGuard)
export class PushController {
 constructor(private readonly push:PushService){}
 @Post('register') register(@Body() b:any){return this.push.register(b.tenantId,b.userId,b.token,b.deviceId);}
 @Post('remove') remove(@Body() b:any){return this.push.remove(b.tenantId,b.userId,b.deviceId);}
 @Post('list') list(@Body() b:any){return this.push.list(b.tenantId,b.userId,b.page);}
 @Post('read') read(@Body() b:any){return this.push.read(b.tenantId,b.userId,b.id);}
}
