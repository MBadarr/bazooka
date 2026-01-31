import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsArray, IsString, IsMongoId, ArrayNotEmpty, ArrayMaxSize } from 'class-validator';
import { RecipientType } from '../schemas/system-notification.schema';

export class MarkNotificationsAsReadDto {
  @ApiProperty({
    description: 'Array of notification IDs to mark as read',
    example: ['507f1f77bcf86cd799439011', '507f1f77bcf86cd799439012'],
    type: [String],
  })
  @IsArray({ message: 'notification_ids must be an array' })
  @ArrayNotEmpty({ message: 'notification_ids array cannot be empty' })
  @ArrayMaxSize(100, { message: 'Cannot mark more than 100 notifications at once' })
  @IsString({ each: true, message: 'Each notification ID must be a string' })
  @IsMongoId({ each: true, message: 'Each notification ID must be a valid MongoDB ObjectId' })
  notification_ids!: string[];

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
    example: '507f1f77bcf86cd799439013',
  })
  @IsString()
  @IsMongoId({ message: 'recipient_id must be a valid MongoDB ObjectId' })
  recipient_id!: string;
}

export class MarkReadNotificationDto {
  @ApiProperty({
    description: 'Notification ID that was marked as read',
    example: '507f1f77bcf86cd799439011',
  })
  id!: string;

  @ApiProperty({
    description: 'Timestamp when notification was marked as read (ISO 8601)',
    example: '2023-10-22T10:30:00.000Z',
  })
  read_at!: string;
}

export class MarkNotificationsAsReadResponseDto {
  @ApiProperty({
    description: 'Array of notifications that were successfully marked as read',
    type: [MarkReadNotificationDto],
  })
  @Type(() => MarkReadNotificationDto)
  updated_notifications!: MarkReadNotificationDto[];
}
