import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type CouponUsageHistoryDocument = HydratedDocument<CouponUsageHistory>;

export enum UsageStatus {
  APPLIED = 'applied',
  PENDING = 'pending',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
  FAILED = 'failed',
}

export enum FraudRisk {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export interface GeoLocation {
  country?: string;
  region?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
}

export interface DeviceFingerprint {
  userAgent?: string;
  browserName?: string;
  browserVersion?: string;
  osName?: string;
  osVersion?: string;
  deviceType?: string;
  screenResolution?: string;
  language?: string;
}

export interface AppliedItem {
  productId: Types.ObjectId;
  vendorId: Types.ObjectId;
  categoryId?: Types.ObjectId;
  subcategoryId?: Types.ObjectId;
  quantity: number;
  unitPrice: number;
  discountApplied: number;
  originalPrice: number;
  finalPrice: number;
}

export interface OrderSnapshot {
  orderId?: Types.ObjectId;
  cartSubtotal: number;
  shippingCost: number;
  taxAmount: number;
  totalAmount: number;
  paymentMethod?: string;
  currency: string;
  items: AppliedItem[];
}

@Schema({ collection: 'coupon_usage_history', timestamps: true, versionKey: false })
export class CouponUsageHistory {
  // === CORE FIELDS ===
  @Prop({ type: String, required: true, index: true })
  couponCode!: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'coupons', required: true, index: true })
  couponId!: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'orders', index: true })
  orderId?: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 0 })
  discountAmount!: number;

  @Prop({ type: Number, required: true, min: 0 })
  originalAmount!: number;

  @Prop({ type: Number, required: true, min: 0 })
  finalAmount!: number;

  @Prop({ type: String, required: true, default: 'KWD' })
  currency!: string;

  @Prop({ type: String, enum: Object.values(UsageStatus), required: true, index: true })
  status!: UsageStatus;

  // === FRAUD DETECTION ===
  @Prop({ type: String, index: true })
  ipAddress?: string;

  @Prop({ type: String })
  userAgent?: string;

  @Prop({ type: String })
  sessionId?: string;

  @Prop({ type: Number, min: 0, max: 100, default: 0 })
  fraudScore!: number;

  @Prop({ type: String, enum: Object.values(FraudRisk), default: FraudRisk.LOW, index: true })
  fraudRisk!: FraudRisk;

  @Prop({ type: Boolean, default: false, index: true })
  flaggedAsFraud!: boolean;

  @Prop({ type: String })
  fraudReason?: string;

  @Prop({ type: Date })
  fraudReviewedAt?: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users' })
  fraudReviewedBy?: Types.ObjectId;

  // === ANALYTICS ===
  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'categories', default: [] })
  appliedCategories!: Types.ObjectId[];

  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'vendors', default: [] })
  appliedVendors!: Types.ObjectId[];

  @Prop({ type: Number, min: 0, default: 0 })
  categoryDiscountAmount!: number;

  @Prop({ type: [String], default: [] })
  campaignTags!: string[];

  @Prop({ type: String })
  affiliateCode?: string;

  @Prop({ type: String })
  promoChannel?: string;

  // === TIMING ANALYTICS ===
  @Prop({ type: Number, min: 0 })
  timeToApplySeconds?: number;

  @Prop({ type: Number, min: 0 })
  timeToCheckoutSeconds?: number;

  @Prop({ type: Date })
  cartCreatedAt?: Date;

  @Prop({ type: Date })
  couponAppliedAt?: Date;

  @Prop({ type: Date })
  checkoutCompletedAt?: Date;

  // === DETAILED TRACKING ===
  @Prop({ type: MongooseSchema.Types.Mixed })
  orderSnapshot?: OrderSnapshot;

  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] })
  appliedItems!: AppliedItem[];

  @Prop({ type: MongooseSchema.Types.Mixed })
  geoLocation?: GeoLocation;

  @Prop({ type: MongooseSchema.Types.Mixed })
  deviceFingerprint?: DeviceFingerprint;

  // === METADATA ===
  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  metadata!: Record<string, any>;

  @Prop({ type: String })
  notes?: string;

  @Prop({ type: Date })
  refundedAt?: Date;

  @Prop({ type: Number, min: 0 })
  refundAmount?: number;

  @Prop({ type: String })
  refundReason?: string;

  // === AUDIT TRAIL ===
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users' })
  processedBy?: Types.ObjectId;

  @Prop({ type: Date })
  lastModifiedAt?: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users' })
  lastModifiedBy?: Types.ObjectId;
}

export const CouponUsageHistorySchema = SchemaFactory.createForClass(CouponUsageHistory);

// === COMPREHENSIVE INDEXES FOR PERFORMANCE ===

// Basic indexes
CouponUsageHistorySchema.index({ couponCode: 1, status: 1 });
CouponUsageHistorySchema.index({ userId: 1, couponCode: 1 });
CouponUsageHistorySchema.index({ couponId: 1, status: 1 });
CouponUsageHistorySchema.index({ orderId: 1 });
CouponUsageHistorySchema.index({ ipAddress: 1 });
CouponUsageHistorySchema.index({ fraudScore: 1 });
CouponUsageHistorySchema.index({ fraudRisk: 1 });
CouponUsageHistorySchema.index({ flaggedAsFraud: 1 });
CouponUsageHistorySchema.index({ status: 1 });

// Compound indexes for complex queries
CouponUsageHistorySchema.index({ userId: 1, couponId: 1, status: 1 });
CouponUsageHistorySchema.index({ couponCode: 1, userId: 1, createdAt: -1 });
CouponUsageHistorySchema.index({ fraudRisk: 1, flaggedAsFraud: 1, createdAt: -1 });
CouponUsageHistorySchema.index({ ipAddress: 1, userId: 1, createdAt: -1 });
CouponUsageHistorySchema.index({ affiliateCode: 1, status: 1, createdAt: -1 });
CouponUsageHistorySchema.index({ appliedCategories: 1, status: 1 });
CouponUsageHistorySchema.index({ appliedVendors: 1, status: 1 });

// Time-based indexes for analytics
CouponUsageHistorySchema.index({ createdAt: -1, status: 1 });
CouponUsageHistorySchema.index({ couponAppliedAt: -1 });
CouponUsageHistorySchema.index({ checkoutCompletedAt: -1 });

// Fraud detection specific indexes
CouponUsageHistorySchema.index(
  {
    ipAddress: 1,
    userAgent: 1,
    createdAt: -1,
  },
  {
    name: 'fraud_detection_idx',
  }
);

CouponUsageHistorySchema.index(
  {
    userId: 1,
    fraudScore: 1,
    createdAt: -1,
  },
  {
    name: 'user_fraud_score_idx',
  }
);

// Pre-save middleware for fraud score calculation
CouponUsageHistorySchema.pre('save', function (next) {
  if (this.isNew || this.isModified('fraudScore')) {
    // Update fraud risk based on score
    if (this.fraudScore >= 80) {
      this.fraudRisk = FraudRisk.CRITICAL;
    } else if (this.fraudScore >= 60) {
      this.fraudRisk = FraudRisk.HIGH;
    } else if (this.fraudScore >= 40) {
      this.fraudRisk = FraudRisk.MEDIUM;
    } else {
      this.fraudRisk = FraudRisk.LOW;
    }

    // Auto-flag high-risk transactions
    if (this.fraudScore >= 70) {
      this.flaggedAsFraud = true;
      this.fraudReason = this.fraudReason || 'Auto-flagged due to high fraud score';
    }
  }

  // Update last modified timestamp
  this.lastModifiedAt = new Date();
  next();
});

CouponUsageHistorySchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: any) => {
    if (ret._id != null) ret.id = ret._id.toString();
    delete ret._id;
    return ret;
  },
});
