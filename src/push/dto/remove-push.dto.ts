import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty } from 'class-validator';
import { PushBaseDto } from './push-base.dto';

export class RemovePushDto extends PushBaseDto {
  @ApiProperty({
    description: 'Unique identifier of the device to remove',
    example: 'chrome-desktop-123',
    required: true,
  })
  @IsString()
  @IsNotEmpty()
  deviceId!: string;
}