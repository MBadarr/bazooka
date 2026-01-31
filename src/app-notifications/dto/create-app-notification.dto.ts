import { IsString, IsNotEmpty, IsEnum, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TargetAudience, NotificationStatus } from '../schemas/app-notification.schema';

export class CreateAppNotificationDto {
  @ApiProperty({ description: 'Notification title (English)', example: 'Weekend Sale' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiProperty({ description: 'Notification title (Arabic)', example: 'تخفيضات نهاية الأسبوع' })
  @IsString()
  @IsNotEmpty()
  arabicTitle!: string;

  @ApiProperty({
    description: 'Notification message (English)',
    example: 'Up to 50% off on selected items.',
  })
  @IsString()
  @IsNotEmpty()
  message!: string;

  @ApiProperty({
    description: 'Notification message (Arabic)',
    example: 'خصومات تصل إلى 50٪ على منتجات مختارة.',
  })
  @IsString()
  @IsNotEmpty()
  arabicMessage!: string;

  @ApiProperty({
    description: 'Target audience for this notification',
    enum: TargetAudience,
    enumName: 'TargetAudience',
    example: TargetAudience.CLIENTS,
  })
  @IsEnum(TargetAudience)
  targetAudience!: TargetAudience;

  @ApiPropertyOptional({
    description: 'Notification status',
    enum: NotificationStatus,
    enumName: 'NotificationStatus',
    example: NotificationStatus.DRAFT,
  })
  @IsEnum(NotificationStatus)
  @IsOptional()
  status?: NotificationStatus;
}
