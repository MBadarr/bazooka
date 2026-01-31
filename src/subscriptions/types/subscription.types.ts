import { BillingCycle, SubscriptionStatus, InvoiceStatus, PaymentMethodType } from '../enums';

export type SubscriptionPlanTier = 'basic' | 'premium' | 'enterprise';

export type CancellationType = 'immediate' | 'end_of_period';

export type RefundType = 'full' | 'partial';

export interface PlanChangeRequest {
  target_plan_id: string;
  billing_cycle?: BillingCycle;
  effective_date?: Date;
  proration_behavior?: 'create_prorations' | 'none';
}

export interface SubscriptionMetrics {
  mrr: number; // Monthly Recurring Revenue
  arr: number; // Annual Recurring Revenue
  churn_rate: number;
  active_subscriptions: number;
  trial_subscriptions: number;
  canceled_subscriptions: number;
}

export interface BillingPeriod {
  start: Date;
  end: Date;
}

export interface ProrationCalculation {
  unused_amount: number;
  new_amount: number;
  prorated_amount: number;
  days_remaining: number;
  total_days: number;
}

export interface PaymentRetryConfig {
  max_attempts: number;
  retry_intervals: number[]; // in hours
  exponential_backoff: boolean;
}

export interface WebhookEvent {
  event_type: string;
  event_id: string;
  created_at: Date;
  data: Record<string, any>;
  signature?: string;
}

export interface SubscriptionFilters {
  status?: SubscriptionStatus[];
  plan_id?: string[];
  vendor_id?: string[];
  billing_cycle?: BillingCycle[];
  created_after?: Date;
  created_before?: Date;
  trial_ending_before?: Date;
}

export interface InvoiceFilters {
  status?: InvoiceStatus[];
  vendor_id?: string[];
  plan_id?: string[];
  amount_min?: number;
  amount_max?: number;
  due_after?: Date;
  due_before?: Date;
  paid_after?: Date;
  paid_before?: Date;
}
