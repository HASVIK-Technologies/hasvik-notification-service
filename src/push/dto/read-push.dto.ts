import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsMongoId, ValidateIf } from 'class-validator';
import { PushBaseDto } from './push-base.dto';

export class ReadPushDto extends PushBaseDto {
  @ApiPropertyOptional({
    description:
      'Notification ID. Omit this field to mark all notifications as read.',
    example: '674c1a2b3c4d5e6f78901236',
    required: false,
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsMongoId()
  id?: string;
}