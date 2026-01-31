import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type CouponDocument = HydratedDocument<Coupon>;

export enum CouponType {
  PERCENTAGE_DISCOUNT = 'percentage_discount',
  FIXED_AMOUNT_DISCOUNT = 'fixed_amount_discount',
  FREE_SHIPPING = 'free_shipping',
  BOGO = 'bogo', // Buy One Get One
  PRODUCT_SPECIFIC_DISCOUNT = 'product_specific_discount',
  VENDOR_SPECIFIC_DISCOUNT = 'vendor_specific_discount',
  MINIMUM_ORDER_VALUE = 'minimum_order_value',
  FIRST_ORDER_ONLY = 'first_order_only',
  LIMITED_USAGE = 'limited_usage',
  USER_SPECIFIC = 'user_specific',
}

export interface BOGOConfig {
  buyQuantity: number;
  getQuantity: number;
  applicableProducts?: Types.ObjectId[];
}

export interface TieredDiscount {
  minAmount: number;
  discount: number;
  discountType: 'percentage' | 'fixed';
}

export interface CategoryDiscount {
  categoryId: Types.ObjectId;
  discount: number;
  discountType: 'percentage' | 'fixed';
}

export enum RecurringType {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  YEARLY = 'yearly',
}

export enum UserTier {
  BRONZE = 'bronze',
  SILVER = 'silver',
  GOLD = 'gold',
  PLATINUM = 'platinum',
  DIAMOND = 'diamond',
}

@Schema({ collection: 'coupons', timestamps: true, versionKey: false })
export class Coupon {
  @Prop({ type: String, required: true, unique: true, trim: true, uppercase: true, index: true })
  code!: string;

  @Prop({ type: String, trim: true, maxlength: 500 })
  description?: string;

  @Prop({
    type: String,
    enum: Object.values(CouponType),
    required: true,
    index: true,
  })
  type!: CouponType;

  @Prop({ type: Number, min: 0 })
  discount?: number;

  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'products', default: [] })
  applicableProducts!: Types.ObjectId[];

  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'vendors', default: [] })
  applicableVendors!: Types.ObjectId[];

  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'users', default: [] })
  applicableUsers!: Types.ObjectId[];

  @Prop({ type: Number, min: 0, default: 0 })
  minOrderValue!: number;

  @Prop({ type: Number, min: 1 })
  maxUsage?: number;

  @Prop({ type: Number, min: 0, default: 0 })
  usageCount!: number;

  @Prop({ type: Number, min: 1 })
  perUserLimit?: number;

  @Prop({ type: Date, required: true, index: true })
  validFrom!: Date;

  @Prop({ type: Date, required: true, index: true })
  validTo!: Date;

  @Prop({ type: Boolean, default: true, index: true })
  isActive!: boolean;

  // BOGO specific configuration
  @Prop({ type: MongooseSchema.Types.Mixed })
  bogoConfig?: BOGOConfig;

  // Free shipping threshold
  @Prop({ type: Number, min: 0 })
  freeShippingThreshold?: number;

  // === CATEGORY TARGETING ===
  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'categories', default: [] })
  applicableCategories!: Types.ObjectId[];

  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'categories', default: [] })
  excludedCategories!: Types.ObjectId[];

  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'subcategories', default: [] })
  applicableSubcategories!: Types.ObjectId[];

  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] })
  categoryDiscounts!: CategoryDiscount[];

  @Prop({ type: Boolean, default: false })
  categoryEligibility!: boolean;

  // === ENHANCED USAGE LIMITS ===
  @Prop({ type: Number, min: 1 })
  maxUsagePerUser?: number;

  @Prop({ type: Number, min: 1 })
  maxUsagePerDay?: number;

  @Prop({ type: Number, default: 0 })
  cooldownPeriodHours!: number;

  // === ADVANCED FEATURES ===
  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] })
  tieredDiscounts!: TieredDiscount[];

  @Prop({ type: String, enum: Object.values(RecurringType) })
  recurringValidity?: RecurringType;

  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'product_variants', default: [] })
  variantEligibility!: Types.ObjectId[];

  // === ANALYTICS & TRACKING ===
  @Prop({ type: Boolean, default: false })
  trackDetailedUsage!: boolean;

  @Prop({ type: [String], default: [] })
  campaignTags!: string[];

  @Prop({ type: String })
  affiliateCode?: string;

  @Prop({ type: [String], enum: Object.values(UserTier), default: [] })
  userTiers!: UserTier[];

  // === METADATA ===
  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  metadata!: Record<string, any>;

  @Prop({ type: Date })
  deletedAt?: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users', required: true })
  userId!: Types.ObjectId;
}

export const CouponSchema = SchemaFactory.createForClass(Coupon);

// Add validation to ensure validTo > validFrom
CouponSchema.pre('save', function (next) {
  if (this.validTo <= this.validFrom) {
    const error = new Error('Valid to date must be after valid from date');
    return next(error);
  }
  next();
});

// Add validation to ensure discount constraints
CouponSchema.pre('save', function (next) {
  if (this.type === CouponType.PERCENTAGE_DISCOUNT && this.discount && this.discount > 100) {
    const error = new Error('Percentage discount cannot exceed 100');
    return next(error);
  }
  if (this.discount !== undefined && this.discount < 0) {
    const error = new Error('Discount cannot be negative');
    return next(error);
  }
  next();
});

// Add comprehensive indexes for performance
CouponSchema.index({ code: 1 }, { unique: true });
CouponSchema.index({ type: 1, isActive: 1 });
CouponSchema.index({ validFrom: 1, validTo: 1 });
CouponSchema.index({ applicableCategories: 1 });
CouponSchema.index({ applicableVendors: 1 });
CouponSchema.index({ campaignTags: 1 });
CouponSchema.index({ affiliateCode: 1 });
CouponSchema.index({ userTiers: 1 });
CouponSchema.index({ deletedAt: 1 }, { sparse: true });

// Compound indexes for complex queries
CouponSchema.index({ isActive: 1, validFrom: 1, validTo: 1 });
CouponSchema.index({ type: 1, isActive: 1, validFrom: 1, validTo: 1 });

CouponSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: any) => {
    if (ret._id != null) ret.id = ret._id.toString();
    delete ret._id;
    return ret;
  },
});
