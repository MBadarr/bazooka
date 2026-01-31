import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsString, IsMongoId } from 'class-validator';
import { RecipientType } from '../schemas/system-notification.schema';

export class GetUnreadCountDto {
  @ApiProperty({
    description: 'Type of recipient (admin, vendor, client)',
    enum: RecipientType,
    example: RecipientType.CLIENT,
  })
  @IsEnum(RecipientType, {
    message: 'recipient_type must be one of: admin, vendor, client',
  })
  recipient_type!: RecipientType;

  @ApiProperty({
    description: 'ID of the recipient',
    example: '507f1f77bcf86cd799439011',
  })
  @IsString()
  @IsMongoId({ message: 'recipient_id must be a valid MongoDB ObjectId' })
  recipient_id!: string;
}

export class UnreadCountResponseDto {
  @ApiProperty({
    description: 'Number of unread notifications',
    example: 5,
  })
  unread_count!: number;

  @ApiProperty({
    description: 'Type of recipient',
    enum: RecipientType,
    example: RecipientType.CLIENT,
  })
  recipient_type!: RecipientType;

  @ApiProperty({
    description: 'ID of the recipient',
    example: '507f1f77bcf86cd799439011',
  })
  recipient_id!: string;
}
