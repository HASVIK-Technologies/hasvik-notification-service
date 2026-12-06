import { ApiProperty } from '@nestjs/swagger';

import {
  IsString,
  IsNotEmpty,
  MinLength,
  MaxLength,
} from 'class-validator';

import { PushBaseDto } from './push-base.dto';

export class RegisterPushDto extends PushBaseDto {
  @ApiProperty({
    description: 'Firebase FCM registration token',
    example: 'sample-firebase-fcm-registration-token',
    required: true,
    minLength: 20,
    maxLength: 4096,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(20)
  @MaxLength(4096)
  token!: string;

  @ApiProperty({
    description: 'Unique device identifier',
    example: 'chrome-desktop-123',
    required: true,
    maxLength: 128,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  deviceId!: string;
}