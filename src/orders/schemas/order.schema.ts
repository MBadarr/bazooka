import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type OrderDocument = HydratedDocument<Order>;

// High-level order lifecycle (business view)
export enum OrderStatus {
  CREATED = 'created', // order created (checkout done)
  CONFIRMED = 'confirmed', // order accepted / inventory reserved
  ON_HOLD = 'on_hold', // manual/fraud/stock hold
  CANCELLED = 'cancelled', // cancelled before fulfillment
  FAILED = 'failed', // unrecoverable error (payment fail / system)
  COMPLETED = 'completed', // delivered + fully paid + no pending returns/refunds
  REFUNDED = 'refunded',
  PACKING = 'packing',
  PICKING = 'picking',
  SHIPPING = 'shipping',
  DELIVERING = 'delivering',
  DELIVERED = 'delivered',
  RETURNED = 'returned',
  REFUND_REQUESTED = 'refund_requested',
  REFUND_APPROVED = 'refund_approved',
  REFUND_REJECTED = 'refund_rejected',
}

// Payment method (how customer paid) — keep processors separate elsewhere
export enum PaymentMethod {
  CARD = 'card',
  BANK_TRANSFER = 'bank_transfer',
  WALLET = 'wallet',
  CRYPTO = 'crypto',
  BNPL = 'bnpl', // buy now pay later
  CASH_ON_DELIVERY = 'cod',
  GOOGLE_PAY = 'google_pay',
  APPLE_PAY = 'apple_pay',
  MYFATOORAH = 'myfatoorah',
  STRIPE = 'stripe',
  PAYPAL = 'paypal',
  KNET = 'knet',
  PAYSTACK = 'paystack',
  RAZORPAY = 'razorpay',
  PAYTM = 'paytm',
  PAYU = 'payu',
  PAYPAL_EXPRESS = 'paypal_express',
  PAYPAL_EXPRESS_CHECKOUT = 'paypal_express_checkout',
  // Integrations like STRIPE / MYFATOORAH / KNET should be stored as paymentProcessor metadata
}

// Canonical payment lifecycle (clear, no duplicates)
export enum PaymentStatus {
  PAYMENT_PENDING = 'payment_pending', // payment initiated / waiting (authorization)
  AUTHORIZED = 'authorized', // auth ok (if used)
  PAID = 'paid', // funds captured/settled
  PAYMENT_FAILED = 'payment_failed', // capture/charge failed
  REFUND_REQUESTED = 'refund_requested',
  REFUNDED = 'refunded',
  PARTIALLY_REFUNDED = 'partially_refunded',
  DISPUTED = 'disputed',
}

// Fulfillment lifecycle at order-line level (what the system tracks)
export enum FulfillmentStatus {
  PENDING = 'pending',
  NOT_FULFILLED = 'not_fulfilled',
  PROCESSING = 'processing', // picking / packing
  PARTIALLY_FULFILLED = 'partially_fulfilled',
  FULFILLED = 'fulfilled', // items handed to shipping / pickup ready
  RETURN_REQUESTED = 'return_requested',
  RETURNED = 'returned',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
}

// Shipment lifecycle (tracking-number / carrier-level) — new, granular
export enum ShipmentStatus {
  CREATED = 'created', // shipment record created, awaiting label
  LABEL_PRINTED = 'label_printed', // label created
  PICKED_UP = 'picked_up', // carrier picked up (or handed to shipper)
  IN_TRANSIT = 'in_transit', // moving in carrier network
  OUT_FOR_DELIVERY = 'out_for_delivery',
  DELIVERED = 'delivered',
  DELIVERY_FAILED = 'delivery_failed', // attempt failed (e.g., address issue)
  EXCEPTION = 'exception', // lost/damaged/other carrier exceptions
  RETURN_IN_TRANSIT = 'return_in_transit', // return shipment routing
  RETURNED_TO_SENDER = 'returned_to_sender',
  CANCELLED = 'cancelled',
}

// Dispute resolution (unchanged but consistent)
export enum DisputeStatus {
  NONE = 'none',
  PENDING = 'pending',
  RESOLVED = 'resolved',
  WON_BY_CUSTOMER = 'won_by_customer',
  WON_BY_VENDOR = 'won_by_vendor',
  WON_BY_ADMIN = 'won_by_admin',
}

export enum orderType {
  ORDER = 'order',
  SUBSCRIPTION = 'subscription',
}

export enum refundStatus {
  NONE = 'none',
  PENDING = 'pending',
  REFUNDED = 'refunded',
  PARTIALLY_REFUNDED = 'partially_refunded',
  PROCESSING = 'processing',
  FAILED = 'failed',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  REFUNDED_BY_VENDOR = 'refunded_by_vendor',
  REFUNDED_BY_ADMIN = 'refunded_by_admin',
  CHARGEBACK = 'chargeback',
  ON_HOLD = 'on_hold',
  SETTLED = 'settled',
}

@Schema()
export class ProductVariant {
  @Prop({ type: String, default: null })
  name!: string; // e.g., "Color", "Size", "Material"

  @Prop({ type: String, default: null })
  value!: string; // e.g., "Red", "Large", "Cotton"

  @Prop({ type: String, default: null })
  displayValue?: string | null; // e.g., "Crimson Red", "L", "100% Cotton"
}

@Schema()
export class TaxBreakdown {
  @Prop({ type: String, default: null })
  taxType!: string; // e.g., "VAT", "GST", "Sales Tax"

  @Prop({ type: Number, default: null })
  rate!: number; // tax rate as percentage (e.g., 18.5 for 18.5%)

  @Prop({ type: Number, default: null })
  taxAmountCents!: number;

  @Prop({ type: String, default: null })
  jurisdiction?: string | null; // e.g., "NY", "CA", "UK"
}

// Flexible fee modeling for order-level and settlement accounting
export enum FeeRecipient {
  PLATFORM = 'platform',
  VENDOR = 'vendor',
  PROCESSOR = 'processor',
  THIRD_PARTY = 'third_party',
}

export enum FeeScope {
  ORDER = 'order',
  ITEM = 'item',
  SHIPPING = 'shipping',
  PAYMENT = 'payment',
  OTHER = 'other',
}

export enum FeeType {
  PLATFORM_COMMISSION = 'platform_commission',
  SERVICE_FEE = 'service_fee',
  MARKETING_FEE = 'marketing_fee',
  PAYMENT_PROCESSING = 'payment_processing',
  VENDOR_COMMISSION = 'vendor_commission',
  SHIPPING_FEE = 'shipping_fee',
  TAX = 'tax',
  DISCOUNT = 'discount',
  OTHER = 'other',
}

@Schema()
export class FeeLine {
  @Prop({ type: String, enum: Object.values(FeeType), default: null })
  code!: FeeType; // e.g., 'platform_commission', 'payment_processing', 'service_fee', 'marketing_fee'

  @Prop({ type: String, default: null })
  label?: string | null;

  @Prop({ type: Number, default: null })
  amountCents!: number;

  @Prop({ type: Number, default: null })
  percentage?: number | null; // e.g., 2.5 for 2.5%

  @Prop({ type: String, enum: Object.values(FeeRecipient), default: null })
  recipient!: FeeRecipient;

  @Prop({ type: String, enum: Object.values(FeeScope), default: FeeScope.ORDER })
  scope!: FeeScope;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  metadata?: Record<string, any>;
}

@Schema()
export class SettlementBreakdown {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users', required: true, index: true })
  vendorId!: Types.ObjectId;

  @Prop({ type: Number, default: 0 })
  grossRevenueCents!: number;

  @Prop({ type: Number, default: 0 })
  discountsCents!: number;

  @Prop({ type: Number, default: 0 })
  taxCents!: number;

  @Prop({ type: Number, default: 0 })
  shippingCents!: number;

  @Prop({ type: [FeeLine], default: [] })
  fees!: FeeLine[];

  @Prop({ type: Number, default: 0 })
  netPayableCents!: number;

  @Prop({ type: String, default: null })
  currency?: string | null;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  metadata?: Record<string, any>;
}

@Schema({ _id: true, timestamps: false, versionKey: false })
export class OrderItem {
  // vendor snapshot for multivendor marketplaces (vendor who owns the product)
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users', required: true, index: true })
  vendorId!: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users', required: true, index: true })
  userId!: Types.ObjectId;

  // reference to product id (not required if product removed — still useful)
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'products', default: null, index: true })
  productId?: Types.ObjectId | null;

  // product snapshot fields:
  @Prop({ type: String, default: null })
  title?: string | null;

  @Prop({ type: String, default: null })
  description?: string | null;

  @Prop({ type: String, default: null })
  sku?: string | null;

  @Prop({ type: String, default: null })
  barcode?: string | null;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'categories', required: true })
  categoryId!: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'categories', default: null })
  subcategoryId?: Types.ObjectId | null;

  // product variants (color, size, etc.)
  @Prop({ type: [ProductVariant], default: [] })
  variants!: ProductVariant[];

  // pricing
  @Prop({ type: Number, required: true })
  unitPriceCents!: number; // unit price at order time (cents)

  @Prop({ type: Number, required: true, min: 1 })
  quantity!: number; // quantity ordered

  @Prop({ type: Number, default: null })
  lineTotalCents!: number; // total price before discounts = unitPriceCents * quantity

  // discounts
  @Prop({ type: Number, default: 0 })
  discountCents!: number; // discount applied to this line (cents)

  @Prop({ type: Number, required: true })
  finalPriceCents!: number; // final payable for this line after discounts

  // tax information
  @Prop({ type: [TaxBreakdown], default: [] })
  taxes!: TaxBreakdown[];

  @Prop({ type: Number, default: 0 })
  totalTaxCents!: number;

  // promotion/coupon applied specifically to this line
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'promotions', default: null })
  appliedPromotionId?: Types.ObjectId | null;

  @Prop({ type: Number, default: 0 })
  promotionDiscountedPrice?: number;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'coupons', default: null })
  appliedCouponId?: Types.ObjectId | null;

  @Prop({ type: Number, default: 0 })
  couponDiscountedPrice?: number;

  @Prop({ type: String, default: null })
  couponCode?: string | null;

  @Prop({ type: Boolean, default: false })
  isLoyaltyPointsAvailable?: boolean;

  @Prop({ type: Number, default: null })
  appliedLoyaltyPoints?: number | null;

  @Prop({ type: Number, default: null })
  appliedGiftLoyaltyPointsAmount?: number | null;

  // fulfillment tracking
  @Prop({
    type: String,
    enum: Object.values(FulfillmentStatus),
    default: FulfillmentStatus.PENDING,
  })
  fulfillmentStatus!: FulfillmentStatus;

  @Prop({ type: Date, default: null })
  reservationExpiresAt?: Date | null;

  // return/exchange information
  @Prop({ type: Boolean, default: true })
  isReturnable!: boolean;

  @Prop({ type: Date, default: null })
  returnWindowExpiresAt?: Date | null;

  // weight and dimensions for shipping
  @Prop({ type: Number, default: 0 })
  weightGrams?: number;

  @Prop({
    type: {
      length: { type: Number, default: 0 },
      width: { type: Number, default: 0 },
      height: { type: Number, default: 0 },
      unit: { type: String, default: 'cm' },
    },
    default: null,
  })
  dimensions?: {
    length?: number;
    width?: number;
    height?: number;
    unit?: string;
  } | null;

  // product images snapshot
  @Prop({ type: [String], default: [] })
  imageUrls!: string[];

  // metadata for additional attributes
  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  metadata?: Record<string, any>;
}

@Schema()
export class PaymentSnapshot {
  @Prop({ type: String, enum: Object.values(PaymentMethod), required: true })
  method!: PaymentMethod;

  @Prop({ type: String, enum: Object.values(PaymentStatus), required: true })
  status!: PaymentStatus;

  @Prop({ type: String, enum: Object.values(DisputeStatus), default: DisputeStatus.NONE })
  disputeStatus!: DisputeStatus;

  @Prop({ type: Number, required: true })
  amountCents!: number;

  @Prop({ type: String, default: null })
  transactionId?: string | null;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  providerResponse?: Record<string, any>;
}

@Schema()
export class BillingAddress {
  @Prop({ type: String, required: true })
  fullName!: string;

  @Prop({ type: String, required: true })
  addressLine1!: string;

  @Prop({ type: String, default: null })
  addressLine2?: string | null;

  @Prop({ type: String, required: true })
  city!: string;

  @Prop({ type: String, required: true })
  state!: string;

  @Prop({ type: String, required: true })
  postalCode!: string;

  @Prop({ type: String, required: true })
  country!: string;

  @Prop({ type: String, default: null })
  taxId?: string | null; // VAT number, GST number, etc.
}

@Schema()
export class OrderTotals {
  @Prop({ type: Number, required: true })
  subtotalCents!: number; // sum of all item lineTotalCents

  @Prop({ type: Number, default: 0 })
  totalDiscountCents!: number; // total discounts applied

  @Prop({ type: Number, default: 0 })
  totalTaxCents!: number; // total tax amount

  @Prop({ type: Number, default: 0 })
  shippingCents!: number; // total shipping cost

  @Prop({ type: Number, default: 0 })
  handlingCents!: number; // handling fees

  @Prop({ type: Number, required: true })
  totalPayableCents!: number; // final amount customer pays

  @Prop({ type: Number, default: 1 })
  exchangeRate?: number; // if different from base currency

  @Prop({ type: String, default: null })
  baseCurrency?: string | null; // original currency if converted
}

@Schema()
export class RefundInfo {
  @Prop({ type: String, enum: refundStatus, default: refundStatus.NONE })
  refundStatus!: refundStatus;

  @Prop({ type: Number, required: true })
  amountCents!: number;

  @Prop({ type: String, required: true })
  reason!: string;

  @Prop({ type: Date, required: true })
  processedAt!: Date;

  @Prop({ type: String, default: null })
  transactionId?: string | null;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  metadata?: Record<string, any>;
}

@Schema()
export class SubscriptionInfo {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'subscriptions', default: null })
  subscriptionId?: Types.ObjectId | null;

  @Prop({ type: String, default: null })
  billingCycle?: string | null; // e.g., "monthly", "yearly"

  @Prop({ type: Date, default: null })
  nextBillingDate?: Date | null;

  @Prop({ type: Boolean, default: false })
  isRecurring!: boolean;
}

@Schema({ collection: 'orders', timestamps: true })
export class Order {
  // unique order number for customer reference
  @Prop({ type: String, required: true, unique: true, index: true })
  orderNumber!: string;

  // buyer (client)
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'vendors', required: true, index: true })
  vendorId!: Types.ObjectId;

  @Prop({ type: String, required: false, index: true })
  transactionId?: string | null;

  // an order may contain items from multiple vendors
  @Prop({ type: [OrderItem], required: true })
  items!: OrderItem[];

  // currency for the order
  @Prop({ type: String, required: true, default: 'KWD' })
  currency!: string;

  // comprehensive totals
  @Prop({ type: OrderTotals, required: true })
  totals!: OrderTotals;

  // billing information
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'addresses', default: null })
  billingAddressId?: Types.ObjectId | null;

  @Prop({ type: BillingAddress, default: null })
  billingAddress?: BillingAddress | null; // snapshot

  // shipping information (can be null for digital products)
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'addresses', default: null })
  userAddressId?: Types.ObjectId | null;

  // payments (history of attempts) — usually the first entry is pending, later updated
  @Prop({ type: [PaymentSnapshot], default: [] })
  payments!: PaymentSnapshot[];

  @Prop({ type: SubscriptionInfo, default: null })
  subscription?: SubscriptionInfo | null;

  // fees/charges at order-level for transparent accounting
  @Prop({ type: [FeeLine], default: [] })
  fees?: FeeLine[];

  // per-vendor settlement breakdown (for marketplaces)
  @Prop({ type: [SettlementBreakdown], default: [] })
  settlements?: SettlementBreakdown[];

  // convenience cents fields for common fee categories (aggregated at order level)
  @Prop({ type: Number, default: 0 })
  platformCommissionCents?: number;

  @Prop({ type: Number, default: 0 })
  paymentProcessingFeeCents?: number;

  @Prop({ type: Number, default: 0 })
  vendorCommissionCents?: number;

  @Prop({ type: Number, default: 0 })
  serviceFeeCents?: number;

  @Prop({ type: Number, default: 0 })
  marketingFeeCents?: number;

  // loyalty adjustments: points earned and used for this order
  @Prop({
    type: {
      earnedPoints: { type: Number, default: 0 },
      usedPoints: { type: Number, default: 0 },
      pointsValueCents: { type: Number, default: 0 },
    },
    default: {},
  })
  loyalty?: {
    earnedPoints?: number;
    usedPoints?: number;
    pointsValueCents?: number;
  };

  // order lifecycle/status
  @Prop({
    type: String,
    enum: Object.values(OrderStatus),
    default: OrderStatus.CREATED,
    index: true,
  })
  orderStatus!: OrderStatus;

  // important dates
  @Prop({ type: Date, default: null })
  confirmedAt?: Date | null;

  @Prop({ type: Date, default: null })
  paidAt?: Date | null;

  /**
   * DEPRECATED: use totals.totalPayableCents (or virtuals totalAmountCents/totalAmountFormatted) instead.
   * Kept for backward-compatibility with legacy admin UI.
   */
  @Prop({ type: String, default: null })
  totalAmount?: string | null;

  /**
   * DEPRECATED: prefer vendorCommissionCents or a FeeLine with code 'vendor_commission'.
   */
  @Prop({ type: String, default: null })
  vendorCommission?: string | null;

  /**
   * DEPRECATED: prefer platformCommissionCents or a FeeLine with code 'platform_commission'.
   */
  @Prop({ type: String, default: null })
  platformFee?: string | null;

  /**
   * DEPRECATED: prefer paymentProcessingFeeCents or a FeeLine with code 'payment_processing'.
   */
  @Prop({ type: String, default: null })
  paymentGatewayCharges?: string | null;

  /**
   * DEPRECATED: compute from totals and fees; provided only for legacy displays.
   */
  @Prop({ type: String, default: null })
  netAmount?: string | null;

  @Prop({ type: Date, default: null })
  shippedAt?: Date | null;

  @Prop({ type: String, enum: Object.values(ShipmentStatus), default: ShipmentStatus.CREATED })
  shipmentStatus!: ShipmentStatus;

  @Prop({ type: Date, default: null })
  deliveredAt?: Date | null;

  @Prop({ type: Date, default: null })
  fulfilledAt?: Date | null;

  @Prop({ type: Date, default: null })
  cancelledAt?: Date | null;

  // refund information
  @Prop({ type: [RefundInfo], default: [] })
  refunds!: RefundInfo[];

  @Prop({ type: Number, default: 0 })
  totalRefundedCents!: number;

  // customer service
  @Prop({ type: String, default: null })
  customerNotes?: string | null;

  @Prop({ type: String, default: null })
  internalNotes?: string | null;

  // risk and fraud
  @Prop({ type: Number, default: 0 })
  riskScore?: number; // 0-100, higher = more risky

  @Prop({ type: Boolean, default: false })
  isFraudulent!: boolean;

  @Prop({ type: Boolean, default: false })
  requiresManualReview!: boolean;

  // source tracking
  @Prop({ type: String, default: null })
  source?: string | null; // e.g., "web", "mobile_app", "api"

  @Prop({ type: String, default: null })
  referrer?: string | null;
  // cancellation/refund metadata
  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  lifecycle?: Record<string, any>;

  // flexible metadata for additional attributes
  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  metadata?: Record<string, any>;
}

export const OrderSchema = SchemaFactory.createForClass(Order);

// Indexes
OrderSchema.index({ userId: 1, createdAt: -1 }); // user's order history
OrderSchema.index({ orderStatus: 1, createdAt: -1 }); // status-based queries
OrderSchema.index({ 'items.vendorId': 1, createdAt: -1 }); // vendor order management
OrderSchema.index({ 'items.productId': 1 }); // product sales tracking
OrderSchema.index({ 'items.categoryId': 1 }); // category-based analytics
OrderSchema.index({ 'items.fulfillmentStatus': 1 }); // fulfillment tracking
OrderSchema.index({ paidAt: 1 }); // payment date queries
OrderSchema.index({ shippedAt: 1 }); // shipping date queries
OrderSchema.index({ deliveredAt: 1 }); // delivery date queries
OrderSchema.index({ 'totals.totalPayableCents': 1, createdAt: -1 }); // revenue analytics
OrderSchema.index({ riskScore: 1, requiresManualReview: 1 }); // fraud detection
OrderSchema.index({ source: 1, createdAt: -1 }); // source analytics
OrderSchema.index({ currency: 1, createdAt: -1 }); // multi-currency support
OrderSchema.index({ transactionId: 1 }, { unique: true, sparse: true }); // payment gateway transaction

// Compound indexes for complex queries
OrderSchema.index({ userId: 1, orderStatus: 1, createdAt: -1 });
OrderSchema.index({ 'items.vendorId': 1, orderStatus: 1, createdAt: -1 });
OrderSchema.index({ orderStatus: 1, 'items.fulfillmentStatus': 1 });
OrderSchema.index({ createdAt: -1, 'totals.totalPayableCents': 1 }); // time-based revenue
OrderSchema.index({ 'fees.code': 1, createdAt: -1 }); // fee analytics
OrderSchema.index({ 'settlements.vendorId': 1, createdAt: -1 }); // settlement lookups

// Admin-friendly virtuals for dashboard without duplicating stored data
// Expose totalAmount as derived values from totals.totalPayableCents
OrderSchema.set('toJSON', { virtuals: true });
OrderSchema.set('toObject', { virtuals: true });

// Alias in cents for analytics/consumers
OrderSchema.virtual('totalAmountCents').get(function (this: OrderDocument) {
  return this.totals?.totalPayableCents ?? 0;
});

// Human-readable currency string, e.g., "KWD 12.34"
OrderSchema.virtual('totalAmountFormatted').get(function (this: OrderDocument) {
  const cents = this.totals?.totalPayableCents ?? 0;
  const amount = (cents / 100).toFixed(2);
  const currency = (this as any).currency || 'KWD';
  return `${currency} ${amount}`;
});

// Formatted helpers for common fee cents fields
OrderSchema.virtual('platformCommissionFormatted').get(function (this: OrderDocument) {
  const cents = (this as any).platformCommissionCents || 0;
  const currency = (this as any).currency || 'KWD';
  return `${currency} ${(cents / 100).toFixed(2)}`;
});

OrderSchema.virtual('paymentProcessingFeeFormatted').get(function (this: OrderDocument) {
  const cents = (this as any).paymentProcessingFeeCents || 0;
  const currency = (this as any).currency || 'KWD';
  return `${currency} ${(cents / 100).toFixed(2)}`;
});

OrderSchema.virtual('vendorCommissionFormatted').get(function (this: OrderDocument) {
  const cents = (this as any).vendorCommissionCents || 0;
  const currency = (this as any).currency || 'KWD';
  return `${currency} ${(cents / 100).toFixed(2)}`;
});

OrderSchema.virtual('serviceFeeFormatted').get(function (this: OrderDocument) {
  const cents = (this as any).serviceFeeCents || 0;
  const currency = (this as any).currency || 'KWD';
  return `${currency} ${(cents / 100).toFixed(2)}`;
});

OrderSchema.virtual('marketingFeeFormatted').get(function (this: OrderDocument) {
  const cents = (this as any).marketingFeeCents || 0;
  const currency = (this as any).currency || 'KWD';
  return `${currency} ${(cents / 100).toFixed(2)}`;
});

// Keep convenience cents fields consistent with canonical fees[] by auto-summing on save
OrderSchema.pre('save', function (next) {
  try {
    const self: any = this as any;

    // 1) Keep convenience cents fields in sync with canonical fees[]
    const fees: any[] = Array.isArray(self.fees) ? self.fees : [];
    const sumByType = (type: FeeType) =>
      fees.filter((f) => f && f.code === type).reduce((acc, f) => acc + (f.amountCents || 0), 0);

    self.platformCommissionCents = sumByType(FeeType.PLATFORM_COMMISSION);
    self.paymentProcessingFeeCents = sumByType(FeeType.PAYMENT_PROCESSING);
    self.vendorCommissionCents = sumByType(FeeType.VENDOR_COMMISSION);
    self.serviceFeeCents = sumByType(FeeType.SERVICE_FEE);
    self.marketingFeeCents = sumByType(FeeType.MARKETING_FEE);

    // 2) Auto-populate legacy string amounts for admin (KWD default, GCC/Kuwait friendly)
    const currency: string = self.currency || 'KWD';
    const fmt = (cents: number) => `${currency} ${(Math.max(0, cents) / 100).toFixed(2)}`;

    const totalPayableCents: number =
      self.totals && typeof self.totals.totalPayableCents === 'number'
        ? self.totals.totalPayableCents
        : 0;

    if (self.totalAmount == null) {
      self.totalAmount = fmt(totalPayableCents);
    }
    if (self.platformFee == null) {
      self.platformFee = fmt(self.platformCommissionCents || 0);
    }
    if (self.paymentGatewayCharges == null) {
      self.paymentGatewayCharges = fmt(self.paymentProcessingFeeCents || 0);
    }
    if (self.vendorCommission == null) {
      self.vendorCommission = fmt(self.vendorCommissionCents || 0);
    }

    // netAmount policy:
    // - Prefer vendor payout net if settlements[] exist (sum of settlements[].netPayableCents)
    // - Otherwise, compute a customer net after typical GCC fees: totalPayable - (platform + processing + service + marketing)
    if (self.netAmount == null) {
      let netCents: number;
      if (Array.isArray(self.settlements) && self.settlements.length > 0) {
        netCents = self.settlements.reduce(
          (acc: number, s: any) => acc + (s?.netPayableCents || 0),
          0
        );
      } else {
        const feesToSubtract =
          (self.platformCommissionCents || 0) +
          (self.paymentProcessingFeeCents || 0) +
          (self.serviceFeeCents || 0) +
          (self.marketingFeeCents || 0);
        netCents = totalPayableCents - feesToSubtract;
      }
      self.netAmount = fmt(netCents);
    }

    return next();
  } catch (err) {
    return next(err as any);
  }
});
