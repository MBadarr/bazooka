import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { ApiProperty } from '@nestjs/swagger';

export type SubscriptionPlanDocument = SubscriptionPlan & Document;

@Schema({
  collection: 'subscription_plans',
  timestamps: true,
  versionKey: false,
})
export class SubscriptionPlan {
  @ApiProperty({ description: 'Plan name in English' })
  @Prop({ required: true, trim: true })
  name_en!: string;

  @ApiProperty({ description: 'Plan name in Arabic' })
  @Prop({ required: true, trim: true })
  name_ar!: string;

  @ApiProperty({ description: 'Plan description in English' })
  @Prop({ required: true, trim: true })
  description_en!: string;

  @ApiProperty({ description: 'Plan description in Arabic' })
  @Prop({ required: true, trim: true })
  description_ar!: string;

  @ApiProperty({ description: 'Unique plan identifier' })
  @Prop({ required: true, unique: true, trim: true, lowercase: true })
  slug!: string;

  @ApiProperty({ description: 'Monthly price in KWD', minimum: 0 })
  @Prop({
    required: true,
    type: Number,
    min: [0, 'Monthly price must be greater than or equal to 0'],
    validate: {
      validator: function (value: number) {
        return value >= 0;
      },
      message: 'Monthly price must be non-negative',
    },
  })
  monthly_price!: number;

  @ApiProperty({ description: 'Yearly price in KWD', minimum: 0 })
  @Prop({
    required: true,
    type: Number,
    min: [0, 'Yearly price must be greater than or equal to 0'],
    validate: {
      validator: function (value: number) {
        return value >= 0;
      },
      message: 'Yearly price must be non-negative',
    },
  })
  yearly_price!: number;

  @ApiProperty({ description: 'Currency code', default: 'KWD' })
  @Prop({ default: 'KWD', enum: ['KWD'] })
  currency!: string;

  @ApiProperty({ description: 'Trial period in days', required: false })
  @Prop({
    type: Number,
    min: [0, 'Trial period must be non-negative'],
    validate: {
      validator: function (value: number) {
        return Number.isInteger(value) && value >= 0;
      },
      message: 'Trial period must be a positive integer',
    },
  })
  trial_period_days?: number;

  @ApiProperty({ description: 'Plan features and capabilities' })
  @Prop({
    type: {
      max_products: {
        type: MongooseSchema.Types.Mixed,
        validate: {
          validator: function (value: unknown) {
            return typeof value === 'number' || value === 'unlimited';
          },
          message: 'max_products must be a number or "unlimited"',
        },
      },
      analytics: { type: Boolean, default: false },
      priority_support: { type: Boolean, default: false },
      custom_branding: { type: Boolean, default: false },
      api_access: { type: Boolean, default: false },
      dedicated_manager: { type: Boolean, default: false },
      white_label: { type: Boolean, default: false },
      advanced_reporting: { type: Boolean, default: false },
      marketing_tools: { type: Boolean, default: false },
      inventory_management: { type: Boolean, default: false },
    },
    _id: false,
    validate: {
      validator: function (features: Record<string, unknown>) {
        // Validate predefined feature sets
        const planType = (this as SubscriptionPlan).plan_type;

        if (planType === 'basic') {
          return (
            typeof features.max_products === 'number' &&
            features.max_products <= 50 &&
            features.analytics === false &&
            features.priority_support === false &&
            features.custom_branding === false &&
            features.api_access === false &&
            features.dedicated_manager === false &&
            features.white_label === false &&
            features.advanced_reporting === false
          );
        }

        if (planType === 'premium') {
          return (
            features.max_products === 'unlimited' &&
            features.analytics === true &&
            features.priority_support === true &&
            features.custom_branding === true &&
            features.api_access === false &&
            features.dedicated_manager === false &&
            features.white_label === false
          );
        }

        if (planType === 'enterprise') {
          return (
            features.max_products === 'unlimited' &&
            features.analytics === true &&
            features.priority_support === true &&
            features.custom_branding === true &&
            features.api_access === true &&
            features.dedicated_manager === true &&
            features.white_label === true &&
            features.advanced_reporting === true
          );
        }

        return true; // Allow custom plans
      },
      message: 'Features do not match predefined plan type requirements',
    },
  })
  features!: {
    max_products: number | 'unlimited';
    analytics: boolean;
    priority_support: boolean;
    custom_branding: boolean;
    api_access: boolean;
    dedicated_manager: boolean;
    white_label: boolean;
    advanced_reporting: boolean;
    marketing_tools?: boolean;
    inventory_management?: boolean;
  };

  @ApiProperty({ description: 'Plan status', enum: ['active', 'inactive', 'archived'] })
  @Prop({
    type: String,
    enum: ['active', 'inactive', 'archived'],
    default: 'active',
    index: true,
  })
  status!: string;

  @ApiProperty({ description: 'Plan type for predefined feature validation' })
  @Prop({
    type: String,
    enum: ['basic', 'premium', 'enterprise', 'custom'],
    default: 'custom',
    index: true,
  })
  plan_type!: string;

  @ApiProperty({ description: 'Whether this is a premium plan' })
  @Prop({ type: Boolean, default: false })
  is_premium!: boolean;

  @ApiProperty({ description: 'Whether this plan is marked as popular' })
  @Prop({ type: Boolean, default: false })
  is_popular!: boolean;

  @ApiProperty({ description: 'Whether this is an enterprise plan' })
  @Prop({ type: Boolean, default: false })
  is_enterprise!: boolean;

  @ApiProperty({ description: 'Plan color for UI display' })
  @Prop({ type: String, default: '#007bff' })
  color!: string;

  @ApiProperty({ description: 'Plan icon identifier' })
  @Prop({ type: String, enum: ['basic', 'premium', 'enterprise'], default: 'basic' })
  icon!: string;

  @ApiProperty({ description: 'Sort order for plan display' })
  @Prop({ type: Number, default: 0, index: true })
  sort_order!: number;

  @ApiProperty({ description: 'User who created this plan' })
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  created_by!: string;

  @ApiProperty({ description: 'User who last updated this plan' })
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  updated_by?: string;

  @ApiProperty({ description: 'Creation timestamp' })
  createdAt?: Date;

  @ApiProperty({ description: 'Last update timestamp' })
  updatedAt?: Date;
}

export const SubscriptionPlanSchema = SchemaFactory.createForClass(SubscriptionPlan);

// Indexes for performance optimization
SubscriptionPlanSchema.index({ status: 1, sort_order: 1 });
SubscriptionPlanSchema.index({ slug: 1 }, { unique: true });
SubscriptionPlanSchema.index({ plan_type: 1, status: 1 });
SubscriptionPlanSchema.index({ is_popular: 1, status: 1 });
SubscriptionPlanSchema.index({ created_by: 1 });

// Transform _id to id in JSON output
SubscriptionPlanSchema.set('toJSON', {
  transform: function (doc, ret) {
    (ret as any).id = ret._id;
    delete (ret as any)._id;
    delete (ret as any).__v;
    return ret;
  },
});
