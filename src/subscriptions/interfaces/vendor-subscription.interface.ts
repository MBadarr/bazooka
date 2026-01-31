import { Document } from 'mongoose';
import { SubscriptionStatus, BillingCycle } from '../enums';

export interface IVendorSubscription {
  vendor_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  start_date: Date;
  trial_starts_at?: Date;
  trial_ends_at?: Date;
  current_period_start: Date;
  current_period_end: Date;
  billing_cycle: BillingCycle;
  auto_renew: boolean;
  cancel_at_period_end: boolean;
  cancellation_requested_at?: Date;
  cancellation_reason?: string;
  myfatoorah_subscription_id?: string;
  myfatoorah_customer_id?: string;
  payment_method_id?: string;
  next_billing_date?: Date;
  next_billing_amount: number;
  failed_payment_count: number;
  last_payment_attempt?: Date;
  metadata?: Record<string, any>;
  created_by: string;
  updated_by?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IVendorSubscriptionDocument extends IVendorSubscription, Document {}
