import {
  IsString,
  IsEnum,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsDateString,
  IsObject,
  Min,
  Max,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BillingCycle } from '../enums/billing-cycle.enum';
import { SubscriptionStatus } from '../enums/subscription-status.enum';

export class AdminCreateVendorSubscriptionDto {
  @ApiProperty({
    description: 'Vendor user ID',
    example: '507f1f77bcf86cd799439011',
  })
  @IsString()
  vendor_id!: string;

  @ApiProperty({
    description: 'Subscription plan ID',
    example: '507f1f77bcf86cd799439012',
  })
  @IsString()
  plan_id!: string;

  @ApiProperty({
    description: 'Subscription status',
    enum: SubscriptionStatus,
    example: SubscriptionStatus.TRIALING,
  })
  @IsEnum(SubscriptionStatus)
  status!: SubscriptionStatus;

  @ApiProperty({
    description: 'Subscription start date',
    example: '2024-01-01T00:00:00.000Z',
  })
  @IsDateString()
  start_date!: string;

  @ApiPropertyOptional({
    description: 'Trial period start date',
    example: '2024-01-01T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  trial_starts_at?: string;

  @ApiPropertyOptional({
    description: 'Trial period end date',
    example: '2024-01-15T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  trial_ends_at?: string;

  @ApiProperty({
    description: 'Current billing period start',
    example: '2024-01-01T00:00:00.000Z',
  })
  @IsDateString()
  current_period_start!: string;

  @ApiProperty({
    description: 'Current billing period end',
    example: '2024-02-01T00:00:00.000Z',
  })
  @IsDateString()
  current_period_end!: string;

  @ApiProperty({
    description: 'Billing cycle',
    enum: BillingCycle,
    example: BillingCycle.MONTHLY,
  })
  @IsEnum(BillingCycle)
  billing_cycle!: BillingCycle;

  @ApiPropertyOptional({
    description: 'Auto-renewal setting',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  auto_renew?: boolean;

  @ApiPropertyOptional({
    description: 'Cancel at end of current period',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  cancel_at_period_end?: boolean;

  @ApiPropertyOptional({
    description: 'When cancellation was requested',
    example: '2024-01-15T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  cancellation_requested_at?: string;

  @ApiPropertyOptional({
    description: 'Reason for cancellation',
    example: 'Customer requested cancellation',
  })
  @IsOptional()
  @IsString()
  cancellation_reason?: string;

  @ApiPropertyOptional({
    description: 'MyFatoorah subscription ID',
    example: 'mf_sub_123456',
  })
  @IsOptional()
  @IsString()
  myfatoorah_subscription_id?: string;

  @ApiPropertyOptional({
    description: 'MyFatoorah customer ID',
    example: 'mf_cust_123456',
  })
  @IsOptional()
  @IsString()
  myfatoorah_customer_id?: string;

  @ApiPropertyOptional({
    description: 'Payment method ID for billing',
    example: 'pm_123456',
  })
  @IsOptional()
  @IsString()
  payment_method_id?: string;

  @ApiPropertyOptional({
    description: 'Billing strategy for payment processing',
    enum: ['regular', 'tokenized', 'recurring'],
    default: 'regular',
  })
  @IsOptional()
  @IsEnum(['regular', 'tokenized', 'recurring'])
  billing_strategy?: string;

  @ApiPropertyOptional({
    description: 'Next billing date',
    example: '2024-02-01T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  next_billing_date?: string;

  @ApiPropertyOptional({
    description: 'Amount for next billing',
    example: 29.99,
    minimum: 0,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  next_billing_amount?: number;

  @ApiPropertyOptional({
    description: 'Number of failed payment attempts',
    example: 0,
    minimum: 0,
    maximum: 5,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  failed_payment_count?: number;

  @ApiPropertyOptional({
    description: 'Last payment attempt timestamp',
    example: '2024-01-01T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  last_payment_attempt?: string;

  @ApiPropertyOptional({
    description: 'Grace period end for past due subscriptions',
    example: '2024-01-08T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  grace_period_end?: string;

  @ApiPropertyOptional({
    description: 'Pending payment checkout URL',
    example: 'https://checkout.myfatoorah.com/...',
  })
  @IsOptional()
  @IsString()
  pending_payment_url?: string;

  @ApiPropertyOptional({
    description: 'Pending payment invoice ID',
    example: 'inv_123456',
  })
  @IsOptional()
  @IsString()
  pending_payment_invoice_id?: string;

  @ApiPropertyOptional({
    description: 'Pending payment created at',
    example: '2024-01-01T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  pending_payment_created_at?: string;

  @ApiPropertyOptional({
    description: 'Previous plan ID for downgrades',
    example: '507f1f77bcf86cd799439013',
  })
  @IsOptional()
  @IsString()
  previous_plan_id?: string;

  @ApiPropertyOptional({
    description: 'Proration amount for plan changes',
    example: 5.99,
  })
  @IsOptional()
  @IsNumber()
  proration_amount?: number;

  @ApiPropertyOptional({
    description: 'Additional metadata',
    example: { source: 'admin_created', notes: 'Special case subscription' },
  })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
