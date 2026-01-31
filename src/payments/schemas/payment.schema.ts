import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type PaymentDocument = HydratedDocument<Payment>;

export enum PaymentStatus {
  PENDING = 'pending',
  AUTHORIZED = 'authorized',
  SUCCESS = 'success',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
  PARTIALLY_REFUNDED = 'partially_refunded',
  DISPUTED = 'disputed',
}

export enum PaymentAttemptStatus {
  INITIATED = 'initiated',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
}

@Schema()
export class PaymentStatusChange {
  @Prop({ type: String, enum: Object.values(PaymentStatus), required: true })
  status!: PaymentStatus;

  @Prop({ type: Date, required: true, default: Date.now })
  timestamp!: Date;

  @Prop({ type: String, default: null })
  reason?: string | null;

  @Prop({ type: String, default: null })
  triggeredBy?: string | null; // user ID, system, webhook, etc.

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  metadata?: Record<string, any>;
}

@Schema()
export class VendorAllocation {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users', required: true })
  vendorId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  vendorName!: string; // snapshot

  @Prop({ type: String, required: true })
  supplierCode!: string; // MyFatoorah supplier code

  @Prop({ type: Number, required: true })
  amountCents!: number;

  @Prop({ type: Number, default: 0 })
  percentage?: number; // percentage of total

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  metadata?: Record<string, any>;
}

@Schema()
export class CustomerPaymentInfo {
  @Prop({ type: String, default: null })
  name?: string | null;

  @Prop({ type: String, default: null })
  email?: string | null;

  @Prop({ type: String, default: null })
  mobile?: string | null;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'addresses', default: null })
  billingAddressId?: Types.ObjectId | null;
}

@Schema()
export class PaymentAttempt {
  @Prop({ type: String, required: true, unique: true })
  attemptId!: string;

  @Prop({ type: String, enum: Object.values(PaymentAttemptStatus), required: true })
  status!: PaymentAttemptStatus;

  @Prop({ type: Number, required: true })
  amountCents!: number;

  @Prop({ type: String, default: null })
  invoiceId?: string | null; // MyFatoorah InvoiceId

  @Prop({ type: String, default: null })
  paymentId?: string | null; // MyFatoorah PaymentId

  @Prop({ type: Number, default: null })
  paymentMethodId?: number | null; // MyFatoorah PaymentMethodId

  @Prop({ type: Date, required: true, default: Date.now })
  initiatedAt!: Date;

  @Prop({ type: Date, default: null })
  completedAt?: Date | null;

  @Prop({ type: String, default: null })
  failureReason?: string | null;

  @Prop({ type: String, default: null })
  gatewayResponse?: string | null;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  metadata?: Record<string, any>;
}

@Schema({ collection: 'payments', timestamps: true })
export class Payment {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'orders', required: false, index: true })
  orderId?: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users', required: true, index: true })
  customerId!: Types.ObjectId;

  @Prop({ type: String, required: true, default: 'KWD' })
  currency!: string;

  @Prop({ type: Number, required: true })
  amountCents!: number; // amount in cents for precision

  @Prop({ type: Number, default: 0 })
  taxAmountCents?: number;

  @Prop({ type: Number, default: 0 })
  shippingAmountCents?: number;

  @Prop({ type: Number, default: 0 })
  discountAmountCents?: number;

  @Prop({ type: String, index: true, default: null })
  invoiceId?: string | null; // MyFatoorah InvoiceId

  @Prop({ type: String, index: true, default: null })
  paymentId?: string | null; // MyFatoorah PaymentId

  @Prop({ type: Number, default: null })
  paymentMethodId?: number | null; // MyFatoorah PaymentMethodId

  @Prop({ type: Boolean, default: false })
  isMultiVendor!: boolean; // whether this payment uses multiple suppliers

  @Prop({ type: [VendorAllocation], default: [] })
  suppliers!: VendorAllocation[]; // vendor allocations for multi-vendor payments

  @Prop({
    type: String,
    enum: Object.values(PaymentStatus),
    default: PaymentStatus.PENDING,
    index: true,
  })
  status!: PaymentStatus;

  @Prop({ type: [PaymentStatusChange], default: [] })
  statusHistory!: PaymentStatusChange[];

  @Prop({ type: [PaymentAttempt], default: [] })
  attempts!: PaymentAttempt[];

  @Prop({ type: String, default: null })
  reservationId?: string | null; // inventory reservation ID

  @Prop({ type: String, default: null })
  failureReason?: string | null;

  @Prop({ type: Number, default: 0 })
  retryCount!: number;

  @Prop({ type: Date, default: null })
  lastReconciledAt?: Date | null;

  @Prop({ type: CustomerPaymentInfo, default: null })
  customerInfo?: CustomerPaymentInfo | null;

  @Prop({ type: Number, default: 0 })
  refundedAmountCents!: number; // total amount refunded

  @Prop({ type: Date, default: null })
  authorizedAt?: Date | null;

  @Prop({ type: Date, default: null })
  paidAt?: Date | null;

  @Prop({ type: Date, default: null })
  failedAt?: Date | null;

  @Prop({ type: Date, default: null })
  cancelledAt?: Date | null;

  @Prop({ type: Date, default: null })
  refundedAt?: Date | null;

  @Prop({ type: String, default: null })
  callbackUrl?: string | null;

  @Prop({ type: String, default: null })
  errorUrl?: string | null;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  metadata?: Record<string, any>;
}

export const PaymentSchema = SchemaFactory.createForClass(Payment);

// Comprehensive Indexes for Performance
PaymentSchema.index({ customerId: 1, createdAt: -1 }); // customer payment history
PaymentSchema.index({ status: 1, createdAt: -1 }); // status-based queries
PaymentSchema.index({ 'suppliers.vendorId': 1, createdAt: -1 }); // vendor payment tracking
PaymentSchema.index({ isMultiVendor: 1, status: 1 }); // multi-vendor payment queries
PaymentSchema.index({ lastReconciledAt: 1 }); // reconciliation tracking
PaymentSchema.index({ paidAt: 1 }); // payment completion tracking
PaymentSchema.index({ currency: 1, createdAt: -1 }); // currency-based analytics
PaymentSchema.index({ retryCount: 1, status: 1 }); // retry tracking
PaymentSchema.index({ reservationId: 1 }); // inventory reservation tracking

// Compound indexes for complex queries
PaymentSchema.index({ customerId: 1, status: 1, createdAt: -1 });
PaymentSchema.index({ orderId: 1, status: 1 });
PaymentSchema.index({ status: 1, isMultiVendor: 1, createdAt: -1 });
PaymentSchema.index({ createdAt: -1, amountCents: 1 }); // time-based revenue analytics
