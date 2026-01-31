import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import {
  IsEnum,
  IsOptional,
  IsNumber,
  Min,
  Max,
  IsString,
  IsBoolean,
  IsMongoId,
} from 'class-validator';
import { RecipientType, NotificationType } from '../schemas/system-notification.schema';

export class GetNotificationsDto {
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

  @ApiPropertyOptional({
    description: 'Page number (starts from 1)',
    default: 1,
    minimum: 1,
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'page must be a number' })
  @Min(1, { message: 'page must be at least 1' })
  page?: number = 1;

  @ApiPropertyOptional({
    description: 'Number of items per page',
    default: 20,
    minimum: 1,
    maximum: 100,
    example: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'page_size must be a number' })
  @Min(1, { message: 'page_size must be at least 1' })
  @Max(100, { message: 'page_size cannot exceed 100' })
  page_size?: number = 20;

  @ApiPropertyOptional({
    description: 'Filter by read status',
    example: false,
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    if (value === '1' || value === 1) return true;
    if (value === '0' || value === 0) return false;
    return value;
  })
  @IsBoolean({ message: 'is_read must be a boolean value' })
  is_read?: boolean;

  @ApiPropertyOptional({
    description: 'Filter by notification type',
    enum: NotificationType,
    example: NotificationType.ORDER_STATUS_CHANGED,
  })
  @IsOptional()
  @IsEnum(NotificationType, {
    message: 'notification_type must be a valid notification type',
  })
  notification_type?: NotificationType;
}
