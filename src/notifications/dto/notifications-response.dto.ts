import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  RecipientType,
  NotificationType,
  NotificationPriority,
} from '../schemas/system-notification.schema';

export class NotificationResponseDto {
  @ApiProperty({
    description: 'Notification ID',
    example: '507f1f77bcf86cd799439011',
  })
  id!: string;

  @ApiProperty({
    description: 'Type of recipient',
    enum: RecipientType,
    example: RecipientType.CLIENT,
  })
  recipientType!: RecipientType;

  @ApiProperty({
    description: 'ID of the recipient',
    example: '507f1f77bcf86cd799439012',
  })
  recipientId!: string;

  @ApiProperty({
    description: 'Type of notification',
    enum: NotificationType,
    example: NotificationType.ORDER_STATUS_CHANGED,
  })
  notificationType!: NotificationType;

  @ApiProperty({
    description: 'Notification title',
    example: 'Order Status Updated',
  })
  title!: string;

  @ApiProperty({
    description: 'Notification message',
    example: 'Your order #12345 has been shipped',
  })
  message!: string;

  @ApiProperty({
    description: 'Whether the notification has been read',
    example: false,
  })
  isRead!: boolean;

  @ApiProperty({
    description: 'Timestamp when notification was read (ISO 8601)',
    example: '2023-10-22T10:30:00.000Z',
    nullable: true,
  })
  readAt?: string | null;

  @ApiProperty({
    description: 'Related order ID',
    example: '507f1f77bcf86cd799439013',
    nullable: true,
  })
  relatedOrderId?: string | null;

  @ApiProperty({
    description: 'Related product ID',
    example: '507f1f77bcf86cd799439014',
    nullable: true,
  })
  relatedProductId?: string | null;

  @ApiProperty({
    description: 'Related KYC ID',
    example: '507f1f77bcf86cd799439015',
    nullable: true,
  })
  relatedKycId?: string | null;

  @ApiProperty({
    description: 'Related user ID',
    example: '507f1f77bcf86cd799439016',
    nullable: true,
  })
  relatedUserId?: string | null;

  @ApiProperty({
    description: 'Additional metadata for client applications',
    example: { orderNumber: 'ORD-12345', deepLink: '/orders/507f1f77bcf86cd799439013' },
  })
  metadata?: Record<string, unknown>;

  @ApiProperty({
    description: 'Notification priority level',
    enum: NotificationPriority,
    example: NotificationPriority.NORMAL,
  })
  priority!: NotificationPriority;

  @ApiProperty({
    description: 'Timestamp when notification was created (ISO 8601)',
    example: '2023-10-22T10:00:00.000Z',
  })
  createdAt!: string;

  @ApiProperty({
    description: 'Timestamp when notification was last updated (ISO 8601)',
    example: '2023-10-22T10:00:00.000Z',
  })
  updatedAt!: string;
}

export class PaginationMetaDto {
  @ApiProperty({
    description: 'Current page number',
    example: 1,
  })
  page!: number;

  @ApiProperty({
    description: 'Number of items per page',
    example: 20,
  })
  pageSize!: number;

  @ApiProperty({
    description: 'Total number of notifications',
    example: 150,
  })
  total!: number;

  @ApiProperty({
    description: 'Total number of pages',
    example: 8,
  })
  totalPages!: number;

  @ApiProperty({
    description: 'Whether there is a next page',
    example: true,
  })
  hasNext!: boolean;

  @ApiProperty({
    description: 'Whether there is a previous page',
    example: false,
  })
  hasPrev!: boolean;
}

export class GetNotificationsResponseDto {
  @ApiProperty({
    description: 'Array of notifications',
    type: [NotificationResponseDto],
  })
  @Type(() => NotificationResponseDto)
  notifications!: NotificationResponseDto[];

  @ApiProperty({
    description: 'Pagination metadata',
    type: PaginationMetaDto,
  })
  @Type(() => PaginationMetaDto)
  pagination!: PaginationMetaDto;
}
