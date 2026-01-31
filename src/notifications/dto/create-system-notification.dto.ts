import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsString,
  IsOptional,
  IsMongoId,
  IsObject,
  MinLength,
  MaxLength,
} from 'class-validator';
import {
  RecipientType,
  NotificationType,
  NotificationPriority,
} from '../schemas/system-notification.schema';

export class CreateSystemNotificationDto {
  @ApiProperty({
    description: 'Type of recipient (admin, vendor, client)',
    enum: RecipientType,
    example: RecipientType.CLIENT,
  })
  @IsEnum(RecipientType, {
    message: 'recipientType must be one of: admin, vendor, client',
  })
  recipientType!: RecipientType;

  @ApiProperty({
    description: 'ID of the recipient',
    example: '507f1f77bcf86cd799439011',
  })
  @IsString()
  @IsMongoId({ message: 'recipientId must be a valid MongoDB ObjectId' })
  recipientId!: string;

  @ApiProperty({
    description: 'Type of notification',
    enum: NotificationType,
    example: NotificationType.ORDER_STATUS_CHANGED,
  })
  @IsEnum(NotificationType, {
    message: 'notificationType must be a valid notification type',
  })
  notificationType!: NotificationType;

  @ApiProperty({
    description: 'Notification title',
    example: 'Order Status Updated',
    minLength: 1,
    maxLength: 200,
  })
  @IsString({ message: 'title must be a string' })
  @MinLength(1, { message: 'title cannot be empty' })
  @MaxLength(200, { message: 'title cannot exceed 200 characters' })
  title!: string;

  @ApiProperty({
    description: 'Notification message',
    example: 'Your order #12345 has been shipped and is on its way to you.',
    minLength: 1,
    maxLength: 1000,
  })
  @IsString({ message: 'message must be a string' })
  @MinLength(1, { message: 'message cannot be empty' })
  @MaxLength(1000, { message: 'message cannot exceed 1000 characters' })
  message!: string;

  @ApiPropertyOptional({
    description: 'Related order ID',
    example: '507f1f77bcf86cd799439012',
  })
  @IsOptional()
  @IsString()
  @IsMongoId({ message: 'relatedOrderId must be a valid MongoDB ObjectId' })
  relatedOrderId?: string;

  @ApiPropertyOptional({
    description: 'Related product ID',
    example: '507f1f77bcf86cd799439013',
  })
  @IsOptional()
  @IsString()
  @IsMongoId({ message: 'relatedProductId must be a valid MongoDB ObjectId' })
  relatedProductId?: string;

  @ApiPropertyOptional({
    description: 'Related KYC ID',
    example: '507f1f77bcf86cd799439014',
  })
  @IsOptional()
  @IsString()
  @IsMongoId({ message: 'relatedKycId must be a valid MongoDB ObjectId' })
  relatedKycId?: string;

  @ApiPropertyOptional({
    description: 'Related user ID',
    example: '507f1f77bcf86cd799439015',
  })
  @IsOptional()
  @IsString()
  @IsMongoId({ message: 'relatedUserId must be a valid MongoDB ObjectId' })
  relatedUserId?: string;

  @ApiPropertyOptional({
    description: 'Related subscription ID',
    example: '507f1f77bcf86cd799439016',
  })
  @IsOptional()
  @IsString()
  @IsMongoId({ message: 'relatedSubscriptionId must be a valid MongoDB ObjectId' })
  relatedSubscriptionId?: string;

  @ApiPropertyOptional({
    description: 'Related invoice ID',
    example: '507f1f77bcf86cd799439017',
  })
  @IsOptional()
  @IsString()
  @IsMongoId({ message: 'relatedInvoiceId must be a valid MongoDB ObjectId' })
  relatedInvoiceId?: string;

  @ApiPropertyOptional({
    description: 'Additional metadata for client applications',
    example: {
      orderNumber: 'ORD-12345',
      deepLink: '/orders/507f1f77bcf86cd799439012',
      trackingNumber: 'TRK123456789',
    },
  })
  @IsOptional()
  @IsObject({ message: 'metadata must be an object' })
  metadata?: Record<string, unknown>;

  @ApiPropertyOptional({
    description: 'Notification priority level',
    enum: NotificationPriority,
    example: NotificationPriority.NORMAL,
    default: NotificationPriority.NORMAL,
  })
  @IsOptional()
  @IsEnum(NotificationPriority, {
    message: 'priority must be a valid notification priority',
  })
  priority?: NotificationPriority;
}

export class CreateSystemNotificationResponseDto {
  @ApiProperty({
    description: 'Created notification ID',
    example: '507f1f77bcf86cd799439016',
  })
  id!: string;

  @ApiProperty({
    description: 'Timestamp when notification was created (ISO 8601)',
    example: '2023-10-22T10:00:00.000Z',
  })
  createdAt!: string;
}
