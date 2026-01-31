import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { ApiProperty } from '@nestjs/swagger';

export type VendorSubscriptionDocument = VendorSubscription & Document;

@Schema({
  collection: 'vendor_subscriptions',
  timestamps: true,
  versionKey: false,
})
export class VendorSubscription {
  @ApiProperty({ description: 'Vendor user ID' })
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  })
  vendor_id!: string;

  @ApiProperty({ description: 'Subscription plan ID' })
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'SubscriptionPlan',
    required: true,
    index: true,
  })
  plan_id!: string;

  @ApiProperty({
    description: 'Subscription status',
    enum: ['trialing', 'active', 'past_due', 'canceled', 'expired', 'paused'],
  })
  @Prop({
    type: String,
    enum: ['trialing', 'active', 'past_due', 'canceled', 'expired', 'paused'],
    default: 'trialing',
    index: true,
  })
  status!: string;

  @ApiProperty({ description: 'Subscription start date' })
  @Prop({ type: Date, required: true })
  start_date!: Date;

  @ApiProperty({ description: 'Trial period start date' })
  @Prop({ type: Date })
  trial_starts_at?: Date;

  @ApiProperty({ description: 'Trial period end date' })
  @Prop({ type: Date })
  trial_ends_at?: Date;

  @ApiProperty({ description: 'Current billing period start' })
  @Prop({ type: Date, required: true, index: true })
  current_period_start!: Date;

  @ApiProperty({ description: 'Current billing period end' })
  @Prop({ type: Date, required: true, index: true })
  current_period_end!: Date;

  @ApiProperty({ description: 'Billing cycle', enum: ['monthly', 'yearly'] })
  @Prop({
    type: String,
    enum: ['monthly', 'yearly'],
    required: true,
    index: true,
  })
  billing_cycle!: string;

  @ApiProperty({ description: 'Auto-renewal setting' })
  @Prop({ type: Boolean, default: true })
  auto_renew!: boolean;

  @ApiProperty({ description: 'Cancel at end of current period' })
  @Prop({ type: Boolean, default: false })
  cancel_at_period_end!: boolean;

  @ApiProperty({ description: 'When cancellation was requested' })
  @Prop({ type: Date })
  cancellation_requested_at?: Date;

  @ApiProperty({ description: 'Reason for cancellation' })
  @Prop({ type: String, trim: true })
  cancellation_reason?: string;

  @ApiProperty({ description: 'MyFatoorah subscription ID' })
  @Prop({ type: String, trim: true, index: true })
  myfatoorah_subscription_id?: string;

  @ApiProperty({ description: 'MyFatoorah customer ID' })
  @Prop({ type: String, trim: true, index: true })
  myfatoorah_customer_id?: string;

  @ApiProperty({ description: 'Payment method ID for billing' })
  @Prop({ type: String, trim: true })
  payment_method_id?: string;

  @ApiProperty({
    description: 'Billing strategy for payment processing',
    enum: ['regular', 'tokenized', 'recurring'],
    default: 'regular',
  })
  @Prop({
    type: String,
    enum: ['regular', 'tokenized', 'recurring'],
    default: 'regular',
    index: true,
  })
  billing_strategy?: string;

  @ApiProperty({ description: 'Next billing date' })
  @Prop({ type: Date, index: true })
  next_billing_date?: Date;

  @ApiProperty({ description: 'Amount for next billing' })
  @Prop({ type: Number, default: 0, min: 0 })
  next_billing_amount!: number;

  @ApiProperty({ description: 'Number of failed payment attempts' })
  @Prop({
    type: Number,
    default: 0,
    min: 0,
    max: [5, 'Failed payment count cannot exceed 5'],
  })
  failed_payment_count!: number;

  @ApiProperty({ description: 'Last payment attempt timestamp' })
  @Prop({ type: Date })
  last_payment_attempt?: Date;

  @ApiProperty({ description: 'Grace period end for past due subscriptions' })
  @Prop({ type: Date })
  grace_period_end?: Date;

  @ApiProperty({ description: 'Pending payment checkout URL' })
  @Prop({ type: String, trim: true })
  pending_payment_url?: string;

  @ApiProperty({ description: 'Pending payment invoice ID' })
  @Prop({ type: String, trim: true })
  pending_payment_invoice_id?: string;

  @ApiProperty({ description: 'Pending payment created at' })
  @Prop({ type: Date })
  pending_payment_created_at?: Date;

  @ApiProperty({ description: 'Previous plan ID for downgrades' })
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'SubscriptionPlan' })
  previous_plan_id?: string;

  @ApiProperty({ description: 'Proration amount for plan changes' })
  @Prop({ type: Number, default: 0 })
  proration_amount?: number;

  @ApiProperty({ description: 'Additional metadata' })
  @Prop({ type: MongooseSchema.Types.Mixed })
  metadata?: Record<string, unknown>;

  @ApiProperty({ description: 'User who created this subscription' })
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  created_by!: string;

  @ApiProperty({ description: 'User who last updated this subscription' })
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  updated_by?: string;

  @ApiProperty({ description: 'Creation timestamp' })
  createdAt?: Date;

  @ApiProperty({ description: 'Last update timestamp' })
  updatedAt?: Date;
}

export const VendorSubscriptionSchema = SchemaFactory.createForClass(VendorSubscription);

// Compound indexes for performance optimization
VendorSubscriptionSchema.index({ vendor_id: 1, status: 1 });
VendorSubscriptionSchema.index({ status: 1, current_period_end: 1 });
VendorSubscriptionSchema.index({ next_billing_date: 1, status: 1 });
VendorSubscriptionSchema.index({ myfatoorah_subscription_id: 1 });
VendorSubscriptionSchema.index({ myfatoorah_customer_id: 1 });
VendorSubscriptionSchema.index({ trial_ends_at: 1, status: 1 });
VendorSubscriptionSchema.index({ grace_period_end: 1, status: 1 });

// Ensure only one active subscription per vendor
VendorSubscriptionSchema.index(
  { vendor_id: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['trialing', 'active', 'past_due'] },
    },
  }
);

// Pre-save middleware for business logic
VendorSubscriptionSchema.pre('save', function (next) {
  const subscription = this as VendorSubscriptionDocument;

  // Set trial dates if trial period exists
  if (subscription.isNew && subscription.trial_starts_at && !subscription.trial_ends_at) {
    // This would be set based on the plan's trial_period_days
    // Implementation would fetch the plan and calculate trial_ends_at
  }

  // Calculate next billing date based on billing cycle
  if (subscription.isModified('current_period_end') || subscription.isModified('billing_cycle')) {
    subscription.next_billing_date = subscription.current_period_end;
  }

  // Reset failed payment count when status changes to active
  if (subscription.isModified('status') && subscription.status === 'active') {
    subscription.failed_payment_count = 0;
    subscription.grace_period_end = undefined;
  }

  // Set grace period for past_due status
  if (subscription.isModified('status') && subscription.status === 'past_due') {
    if (!subscription.grace_period_end) {
      const gracePeriod = new Date();
      gracePeriod.setDate(gracePeriod.getDate() + 7); // 7 days grace period
      subscription.grace_period_end = gracePeriod;
    }
  }

  next();
});

// Transform _id to id in JSON output
VendorSubscriptionSchema.set('toJSON', {
  transform: function (doc, ret) {
    (ret as any).id = ret._id;
    delete (ret as any)._id;
    delete (ret as any).__v;
    return ret;
  },
});

// Virtual for checking if subscription is in trial
VendorSubscriptionSchema.virtual('is_in_trial').get(function (this: VendorSubscriptionDocument) {
  const now = new Date();
  return this.status === 'trialing' && this.trial_ends_at && now < this.trial_ends_at;
});

// Virtual for checking if subscription is past due with grace period
VendorSubscriptionSchema.virtual('is_in_grace_period').get(function (
  this: VendorSubscriptionDocument
) {
  const now = new Date();
  return this.status === 'past_due' && this.grace_period_end && now < this.grace_period_end;
});

// Virtual for days remaining in trial
VendorSubscriptionSchema.virtual('trial_days_remaining').get(function (
  this: VendorSubscriptionDocument
) {
  const now = new Date();
  const isInTrial = this.status === 'trialing' && this.trial_ends_at && now < this.trial_ends_at;

  if (!isInTrial || !this.trial_ends_at) return 0;

  const diffTime = this.trial_ends_at.getTime() - now.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});
