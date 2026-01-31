import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BillingCycle } from '../enums/billing-cycle.enum';
import { SubscriptionStatus } from '../enums/subscription-status.enum';

// Import the main SubscriptionPlanResponseDto from its dedicated file
import { SubscriptionPlanResponseDto } from './subscription-plan-response.dto';

export class SubscriptionResponseDto {
  @ApiProperty({ description: 'Subscription ID' })
  id!: string;

  @ApiProperty({ description: 'Vendor ID' })
  vendor_id!: string;

  @ApiProperty({ description: 'Subscription plan details' })
  plan_id!: SubscriptionPlanResponseDto;

  @ApiProperty({
    description: 'Subscription status',
    enum: SubscriptionStatus,
  })
  status!: SubscriptionStatus;

  @ApiProperty({ description: 'Subscription start date' })
  start_date!: Date;

  @ApiPropertyOptional({ description: 'Trial start date' })
  trial_starts_at?: Date;

  @ApiPropertyOptional({ description: 'Trial end date' })
  trial_ends_at?: Date;

  @ApiProperty({ description: 'Current period start' })
  current_period_start!: Date;

  @ApiProperty({ description: 'Current period end' })
  current_period_end!: Date;

  @ApiProperty({
    description: 'Billing cycle',
    enum: BillingCycle,
  })
  billing_cycle!: BillingCycle;

  @ApiProperty({ description: 'Auto-renewal setting' })
  auto_renew!: boolean;

  @ApiProperty({ description: 'Cancel at end of period' })
  cancel_at_period_end!: boolean;

  @ApiPropertyOptional({ description: 'Cancellation requested date' })
  cancellation_requested_at?: Date;

  @ApiPropertyOptional({ description: 'Cancellation reason' })
  cancellation_reason?: string;

  @ApiPropertyOptional({ description: 'Next billing date' })
  next_billing_date?: Date;

  @ApiProperty({ description: 'Next billing amount' })
  next_billing_amount!: number;

  @ApiProperty({ description: 'Failed payment count' })
  failed_payment_count!: number;

  @ApiPropertyOptional({ description: 'Last payment attempt' })
  last_payment_attempt?: Date;

  @ApiPropertyOptional({ description: 'Grace period end' })
  grace_period_end?: Date;

  @ApiProperty({ description: 'Creation date' })
  createdAt!: Date;

  @ApiProperty({ description: 'Last update date' })
  updatedAt!: Date;
}

export class CheckoutResponseDto {
  @ApiProperty({ description: 'Created subscription' })
  subscription!: SubscriptionResponseDto;

  @ApiProperty({ description: 'Checkout URL for payment' })
  checkoutUrl!: string;

  @ApiProperty({ description: 'MyFatoorah invoice ID' })
  invoiceId!: string;

  @ApiPropertyOptional({ description: 'MyFatoorah payment ID' })
  paymentId?: string;
}

export class PlanChangeResponseDto {
  @ApiProperty({ description: 'Updated subscription' })
  subscription!: SubscriptionResponseDto;

  @ApiProperty({ description: 'Proration amount' })
  prorationAmount!: number;

  @ApiPropertyOptional({ description: 'Checkout URL if additional payment required' })
  checkoutUrl?: string;

  @ApiPropertyOptional({ description: 'Invoice ID if payment required' })
  invoiceId?: string;

  @ApiPropertyOptional({ description: 'Payment ID if payment required' })
  paymentId?: string;

  @ApiProperty({ description: 'Effective date of the change' })
  effectiveDate!: Date;
}

export class CancellationResponseDto {
  @ApiProperty({ description: 'Canceled subscription' })
  subscription!: SubscriptionResponseDto;

  @ApiProperty({ description: 'Effective cancellation date' })
  effectiveDate!: Date;

  @ApiPropertyOptional({ description: 'Refund amount if applicable' })
  refundAmount?: number;

  @ApiPropertyOptional({ description: 'Refund ID if processed' })
  refundId?: string;
}

export class ReactivationResponseDto {
  @ApiProperty({ description: 'Reactivated subscription' })
  subscription!: SubscriptionResponseDto;

  @ApiPropertyOptional({ description: 'Checkout URL for payment' })
  checkoutUrl?: string;

  @ApiPropertyOptional({ description: 'Invoice ID' })
  invoiceId?: string;

  @ApiPropertyOptional({ description: 'Payment ID' })
  paymentId?: string;
}
