import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId, IsNotEmpty } from 'class-validator';

export class PushBaseDto {
  @ApiProperty({
    description: 'Unique identifier of the tenant',
    example: '674c1a2b3c4d5e6f78901234',
    required: true,
  })
  @IsMongoId()
  @IsNotEmpty()
  tenantId!: string;

  @ApiProperty({
    description: 'Unique identifier of the user',
    example: '674c1a2b3c4d5e6f78901235',
    required: true,
  })
  @IsMongoId()
  @IsNotEmpty()
  userId!: string;
}