import { IsString, IsEnum, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { TargetAudience, NotificationStatus } from '../schemas/app-notification.schema';

export class UpdateAppNotificationDto {
  @ApiPropertyOptional({ description: 'Notification title (English)', example: 'Weekend Sale' })
  @IsString()
  @IsOptional()
  title?: string;

  @ApiPropertyOptional({
    description: 'Notification title (Arabic)',
    example: 'تخفيضات نهاية الأسبوع',
  })
  @IsString()
  @IsOptional()
  arabicTitle?: string;

  @ApiPropertyOptional({
    description: 'Notification message (English)',
    example: 'Up to 50% off on selected items.',
  })
  @IsString()
  @IsOptional()
  message?: string;

  @ApiPropertyOptional({
    description: 'Notification message (Arabic)',
    example: 'خصومات تصل إلى 50٪ على منتجات مختارة.',
  })
  @IsString()
  @IsOptional()
  arabicMessage?: string;

  @ApiPropertyOptional({
    description: 'Target audience for this notification',
    enum: TargetAudience,
    enumName: 'TargetAudience',
  })
  @IsEnum(TargetAudience)
  @IsOptional()
  targetAudience?: TargetAudience;

  @ApiPropertyOptional({
    description: 'Notification status',
    enum: NotificationStatus,
    enumName: 'NotificationStatus',
  })
  @IsEnum(NotificationStatus)
  @IsOptional()
  status?: NotificationStatus;
}
