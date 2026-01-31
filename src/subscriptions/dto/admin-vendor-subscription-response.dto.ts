import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BillingCycle } from '../enums/billing-cycle.enum';
import { SubscriptionStatus } from '../enums/subscription-status.enum';

export class VendorDetailsDto {
  @ApiProperty({ description: 'Vendor ID' })
  id!: string;

  @ApiProperty({ description: 'Vendor email' })
  email!: string;

  @ApiProperty({ description: 'Vendor name' })
  name!: string;

  @ApiPropertyOptional({ description: 'Vendor phone' })
  phone?: string;

  @ApiProperty({ description: 'Vendor status' })
  status!: string;

  @ApiProperty({ description: 'Vendor creation date' })
  createdAt!: Date;
}

export class PlanDetailsDto {
  @ApiProperty({ description: 'Plan ID' })
  id!: string;

  @ApiProperty({ description: 'Plan name' })
  name!: string;

  @ApiProperty({ description: 'Plan type' })
  type!: string;

  @ApiProperty({ description: 'Plan description' })
  description!: string;

  @ApiProperty({ description: 'Monthly price' })
  monthly_price!: number;

  @ApiProperty({ description: 'Yearly price' })
  yearly_price!: number;

  @ApiProperty({ description: 'Plan features' })
  features!: Record<string, any>;

  @ApiProperty({ description: 'Plan status' })
  status!: string;
}

export class AdminVendorSubscriptionResponseDto {
  @ApiProperty({ description: 'Subscription ID' })
  id!: string;

  @ApiProperty({ description: 'Vendor ID' })
  vendor_id!: string;

  @ApiPropertyOptional({ description: 'Vendor details (if populated)' })
  vendor_details?: VendorDetailsDto;

  @ApiProperty({ description: 'Subscription plan ID' })
  plan_id!: string;

  @ApiPropertyOptional({ description: 'Plan details (if populated)' })
  plan_details?: PlanDetailsDto;

  @ApiProperty({
    description: 'Subscription status',
    enum: SubscriptionStatus,
  })
  status!: SubscriptionStatus;

  @ApiProperty({ description: 'Subscription start date' })
  start_date!: Date;

  @ApiPropertyOptional({ description: 'Trial period start date' })
  trial_starts_at?: Date;

  @ApiPropertyOptional({ description: 'Trial period end date' })
  trial_ends_at?: Date;

  @ApiProperty({ description: 'Current billing period start' })
  current_period_start!: Date;

  @ApiProperty({ description: 'Current billing period end' })
  current_period_end!: Date;

  @ApiProperty({
    description: 'Billing cycle',
    enum: BillingCycle,
  })
  billing_cycle!: BillingCycle;

  @ApiProperty({ description: 'Auto-renewal setting' })
  auto_renew!: boolean;

  @ApiProperty({ description: 'Cancel at end of current period' })
  cancel_at_period_end!: boolean;

  @ApiPropertyOptional({ description: 'When cancellation was requested' })
  cancellation_requested_at?: Date;

  @ApiPropertyOptional({ description: 'Reason for cancellation' })
  cancellation_reason?: string;

  @ApiPropertyOptional({ description: 'MyFatoorah subscription ID' })
  myfatoorah_subscription_id?: string;

  @ApiPropertyOptional({ description: 'MyFatoorah customer ID' })
  myfatoorah_customer_id?: string;

  @ApiPropertyOptional({ description: 'Payment method ID for billing' })
  payment_method_id?: string;

  @ApiProperty({
    description: 'Billing strategy for payment processing',
    enum: ['regular', 'tokenized', 'recurring'],
  })
  billing_strategy!: string;

  @ApiPropertyOptional({ description: 'Next billing date' })
  next_billing_date?: Date;

  @ApiProperty({ description: 'Amount for next billing' })
  next_billing_amount!: number;

  @ApiProperty({ description: 'Number of failed payment attempts' })
  failed_payment_count!: number;

  @ApiPropertyOptional({ description: 'Last payment attempt timestamp' })
  last_payment_attempt?: Date;

  @ApiPropertyOptional({ description: 'Grace period end for past due subscriptions' })
  grace_period_end?: Date;

  @ApiPropertyOptional({ description: 'Pending payment checkout URL' })
  pending_payment_url?: string;

  @ApiPropertyOptional({ description: 'Pending payment invoice ID' })
  pending_payment_invoice_id?: string;

  @ApiPropertyOptional({ description: 'Pending payment created at' })
  pending_payment_created_at?: Date;

  @ApiPropertyOptional({ description: 'Previous plan ID for downgrades' })
  previous_plan_id?: string;

  @ApiPropertyOptional({ description: 'Proration amount for plan changes' })
  proration_amount?: number;

  @ApiPropertyOptional({ description: 'Additional metadata' })
  metadata?: Record<string, unknown>;

  @ApiProperty({ description: 'User who created this subscription' })
  created_by!: string;

  @ApiPropertyOptional({ description: 'User who last updated this subscription' })
  updated_by?: string;

  @ApiProperty({ description: 'Creation timestamp' })
  createdAt!: Date;

  @ApiProperty({ description: 'Last update timestamp' })
  updatedAt!: Date;

  // Virtual fields
  @ApiPropertyOptional({ description: 'Whether subscription is in trial period' })
  is_in_trial?: boolean;

  @ApiPropertyOptional({ description: 'Whether subscription is in grace period' })
  is_in_grace_period?: boolean;

  @ApiPropertyOptional({ description: 'Days remaining in trial' })
  trial_days_remaining?: number;
}

export class AdminVendorSubscriptionListResponseDto {
  @ApiProperty({
    description: 'List of vendor subscriptions',
    type: [AdminVendorSubscriptionResponseDto],
  })
  subscriptions!: AdminVendorSubscriptionResponseDto[];

  @ApiProperty({ description: 'Total number of subscriptions' })
  total!: number;

  @ApiProperty({ description: 'Current page number' })
  page!: number;

  @ApiProperty({ description: 'Number of items per page' })
  limit!: number;

  @ApiProperty({ description: 'Total number of pages' })
  totalPages!: number;

  @ApiProperty({ description: 'Whether there is a next page' })
  hasNextPage!: boolean;

  @ApiProperty({ description: 'Whether there is a previous page' })
  hasPrevPage!: boolean;
}

export class AdminVendorSubscriptionStatsDto {
  @ApiProperty({ description: 'Total number of subscriptions' })
  total_subscriptions!: number;

  @ApiProperty({ description: 'Number of active subscriptions' })
  active_subscriptions!: number;

  @ApiProperty({ description: 'Number of trialing subscriptions' })
  trialing_subscriptions!: number;

  @ApiProperty({ description: 'Number of past due subscriptions' })
  past_due_subscriptions!: number;

  @ApiProperty({ description: 'Number of canceled subscriptions' })
  canceled_subscriptions!: number;

  @ApiProperty({ description: 'Number of expired subscriptions' })
  expired_subscriptions!: number;

  @ApiProperty({ description: 'Number of paused subscriptions' })
  paused_subscriptions!: number;

  @ApiProperty({ description: 'Total monthly recurring revenue' })
  total_mrr!: number;

  @ApiProperty({ description: 'Average subscription value' })
  average_subscription_value!: number;

  @ApiProperty({ description: 'Subscriptions created this month' })
  new_subscriptions_this_month!: number;

  @ApiProperty({ description: 'Subscriptions canceled this month' })
  canceled_subscriptions_this_month!: number;

  @ApiProperty({ description: 'Churn rate percentage' })
  churn_rate!: number;
}
