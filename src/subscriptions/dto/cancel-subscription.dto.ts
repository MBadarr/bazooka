import { IsEnum, IsOptional, IsString, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CancelSubscriptionDto {
  @ApiProperty({
    description: 'Type of cancellation',
    enum: ['immediate', 'end_of_period'],
    example: 'end_of_period',
  })
  @IsEnum(['immediate', 'end_of_period'])
  cancelationType!: 'immediate' | 'end_of_period';

  @ApiPropertyOptional({ description: 'Reason for cancellation' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({
    description: 'Whether confirmation is required for paid subscriptions',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  requireConfirmation?: boolean;
}
