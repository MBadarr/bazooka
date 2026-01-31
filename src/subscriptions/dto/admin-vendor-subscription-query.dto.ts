import {
  IsOptional,
  IsString,
  IsEnum,
  IsDateString,
  IsNumber,
  Min,
  Max,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import { BillingCycle } from '../enums/billing-cycle.enum';

export class AdminVendorSubscriptionQueryDto {
  @ApiPropertyOptional({
    description: 'Filter by vendor ID',
    example: '507f1f77bcf86cd799439011',
  })
  @IsOptional()
  @IsString()
  vendor_id?: string;

  @ApiPropertyOptional({
    description: 'Filter by plan ID',
    example: '507f1f77bcf86cd799439012',
  })
  @IsOptional()
  @IsString()
  plan_id?: string;

  @ApiPropertyOptional({
    description: 'Filter by subscription status',
    enum: SubscriptionStatus,
    example: SubscriptionStatus.ACTIVE,
  })
  @IsOptional()
  @IsEnum(SubscriptionStatus)
  status?: SubscriptionStatus;

  @ApiPropertyOptional({
    description: 'Filter by billing cycle',
    enum: BillingCycle,
    example: BillingCycle.MONTHLY,
  })
  @IsOptional()
  @IsEnum(BillingCycle)
  billing_cycle?: BillingCycle;

  @ApiPropertyOptional({
    description: 'Filter by billing strategy',
    enum: ['regular', 'tokenized', 'recurring'],
    example: 'regular',
  })
  @IsOptional()
  @IsEnum(['regular', 'tokenized', 'recurring'])
  billing_strategy?: string;

  @ApiPropertyOptional({
    description: 'Filter by auto-renewal setting',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  auto_renew?: boolean;

  @ApiPropertyOptional({
    description: 'Filter by cancel at period end setting',
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  cancel_at_period_end?: boolean;

  @ApiPropertyOptional({
    description: 'Filter subscriptions created after this date',
    example: '2024-01-01T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  created_after?: string;

  @ApiPropertyOptional({
    description: 'Filter subscriptions created before this date',
    example: '2024-12-31T23:59:59.999Z',
  })
  @IsOptional()
  @IsDateString()
  created_before?: string;

  @ApiPropertyOptional({
    description: 'Filter subscriptions with trial ending after this date',
    example: '2024-01-15T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  trial_ends_after?: string;

  @ApiPropertyOptional({
    description: 'Filter subscriptions with trial ending before this date',
    example: '2024-01-30T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  trial_ends_before?: string;

  @ApiPropertyOptional({
    description: 'Filter subscriptions with next billing after this date',
    example: '2024-02-01T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  next_billing_after?: string;

  @ApiPropertyOptional({
    description: 'Filter subscriptions with next billing before this date',
    example: '2024-02-28T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  next_billing_before?: string;

  @ApiPropertyOptional({
    description: 'Filter by minimum failed payment count',
    example: 1,
    minimum: 0,
  })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(0)
  min_failed_payments?: number;

  @ApiPropertyOptional({
    description: 'Filter by maximum failed payment count',
    example: 3,
    minimum: 0,
    maximum: 5,
  })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(0)
  @Max(5)
  max_failed_payments?: number;

  @ApiPropertyOptional({
    description: 'Search by vendor email or name',
    example: 'john@example.com',
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description: 'Sort field',
    enum: [
      'createdAt',
      'updatedAt',
      'start_date',
      'trial_ends_at',
      'current_period_end',
      'next_billing_date',
      'failed_payment_count',
    ],
    default: 'createdAt',
  })
  @IsOptional()
  @IsString()
  sort_by?: string;

  @ApiPropertyOptional({
    description: 'Sort order',
    enum: ['asc', 'desc'],
    default: 'desc',
  })
  @IsOptional()
  @IsEnum(['asc', 'desc'])
  sort_order?: 'asc' | 'desc';

  @ApiPropertyOptional({
    description: 'Page number for pagination',
    example: 1,
    minimum: 1,
    default: 1,
  })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(1)
  page?: number;

  @ApiPropertyOptional({
    description: 'Number of items per page',
    example: 20,
    minimum: 1,
    maximum: 100,
    default: 20,
  })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({
    description: 'Include populated vendor details',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  include_vendor?: boolean;

  @ApiPropertyOptional({
    description: 'Include populated plan details',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  include_plan?: boolean;
}
