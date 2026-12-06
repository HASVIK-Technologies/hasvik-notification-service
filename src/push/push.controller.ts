import {
  Body,
  Controller,
  Post,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';

import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';

import { InternalAuthGuard } from '../auth.guard';
import { PushService } from './push.service';

import {
  RegisterPushDto,
  RemovePushDto,
  ListPushDto,
  ReadPushDto,
} from './dto';

@ApiTags('Push Notifications')
@ApiBearerAuth()
@Controller('v1/push')
@UseGuards(InternalAuthGuard)
export class PushController {
  constructor(private readonly pushService: PushService) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Register a device for push notifications',
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Device registered successfully',
  })
  async register(@Body() body: RegisterPushDto) {
    return this.pushService.register(
      body.tenantId,
      body.userId,
      body.token,
      body.deviceId,
    );
  }

  @Post('remove')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Remove a registered device',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Device removed successfully',
  })
  async remove(@Body() body: RemovePushDto) {
    return this.pushService.remove(
      body.tenantId,
      body.userId,
      body.deviceId,
    );
  }

  @Post('list')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get paginated push notifications',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Notifications retrieved successfully',
  })
  async list(@Body() body: ListPushDto) {
    return this.pushService.list(
      body.tenantId,
      body.userId,
      body.page ?? 1,
    );
  }

  @Post('read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mark a notification as read',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Notification marked as read successfully',
  })
  async read(@Body() body: ReadPushDto) {
    return this.pushService.read(
      body.tenantId,
      body.userId,
      body.id,
    );
  }
}