import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type WebhookEventDocument = HydratedDocument<WebhookEvent>;

export enum WebhookEventType {
  PAYMENT_SUCCESS = 'payment_success',
  PAYMENT_FAILED = 'payment_failed',
  PAYMENT_CANCELLED = 'payment_cancelled',
  REFUND_SUCCESS = 'refund_success',
  REFUND_FAILED = 'refund_failed',
  INVOICE_CREATED = 'invoice_created',
  INVOICE_EXPIRED = 'invoice_expired',
  CHARGEBACK_CREATED = 'chargeback_created',
  DISPUTE_CREATED = 'dispute_created',
  UNKNOWN = 'unknown',
}

export enum WebhookEventStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  PROCESSED = 'processed',
  FAILED = 'failed',
  IGNORED = 'ignored',
  DUPLICATE = 'duplicate',
}

export enum WebhookSource {
  MYFATOORAH = 'myfatoorah',
  INTERNAL = 'internal',
  MANUAL = 'manual',
}

@Schema({ collection: 'webhook_events', timestamps: true })
export class WebhookEvent {
  @Prop({ required: true, unique: true, index: true })
  eventKey!: string; // computed hash or provider event id

  @Prop({ type: String, default: null })
  providerEventId?: string | null;

  @Prop({ type: String, enum: Object.values(WebhookEventType), required: true, index: true })
  eventType!: WebhookEventType;

  @Prop({ type: String, enum: Object.values(WebhookSource), required: true, index: true })
  source!: WebhookSource;

  @Prop({
    type: String,
    enum: Object.values(WebhookEventStatus),
    default: WebhookEventStatus.PENDING,
    index: true,
  })
  status!: WebhookEventStatus;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'payments', default: null, index: true })
  paymentId?: Types.ObjectId | null;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'orders', default: null, index: true })
  orderId?: Types.ObjectId | null;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users', default: null, index: true })
  customerId?: Types.ObjectId | null;

  @Prop({ type: String, default: null, index: true })
  externalPaymentId?: string | null; // MyFatoorah PaymentId

  @Prop({ type: String, default: null, index: true })
  externalInvoiceId?: string | null; // MyFatoorah InvoiceId

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  payload!: Record<string, any>; // raw webhook payload

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  processedData?: Record<string, any>; // processed/normalized data

  @Prop({ type: Date, default: null })
  processedAt?: Date | null;

  @Prop({ type: Date, default: null })
  firstAttemptAt?: Date | null;

  @Prop({ type: Date, default: null })
  lastAttemptAt?: Date | null;

  @Prop({ type: Number, default: 0 })
  attemptCount!: number;

  @Prop({ type: Number, default: 3 })
  maxRetries!: number;

  @Prop({ type: String, default: null })
  errorMessage?: string | null;

  @Prop({ type: [String], default: [] })
  errorHistory!: string[]; // history of error messages

  @Prop({ type: String, default: null })
  signature?: string | null; // webhook signature for verification

  @Prop({ type: Boolean, default: false })
  signatureVerified!: boolean;

  @Prop({ type: String, default: null })
  ipAddress?: string | null; // IP address of webhook sender

  @Prop({ type: String, default: null })
  userAgent?: string | null; // user agent of webhook sender

  @Prop({ type: Number, default: null })
  processingTimeMs?: number | null; // time taken to process webhook

  @Prop({ type: Date, default: null })
  nextRetryAt?: Date | null; // when to retry if failed

  @Prop({ type: Boolean, default: false })
  isDuplicate!: boolean; // whether this is a duplicate event

  @Prop({ type: String, default: null })
  duplicateOfEventId?: string | null; // original event ID if duplicate

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  metadata?: Record<string, any>; // additional metadata
}

export const WebhookEventSchema = SchemaFactory.createForClass(WebhookEvent);

// Comprehensive Indexes for Performance
WebhookEventSchema.index({ eventType: 1, createdAt: -1 }); // event type queries
WebhookEventSchema.index({ source: 1, createdAt: -1 }); // source-based queries
WebhookEventSchema.index({ status: 1, createdAt: -1 }); // status-based queries
WebhookEventSchema.index({ customerId: 1, createdAt: -1 }); // customer events
WebhookEventSchema.index({ processedAt: 1 }); // processing time queries
WebhookEventSchema.index({ nextRetryAt: 1 }); // retry scheduling
WebhookEventSchema.index({ isDuplicate: 1, duplicateOfEventId: 1 }); // duplicate tracking
WebhookEventSchema.index({ signatureVerified: 1, status: 1 }); // security queries

// Compound indexes for complex queries
WebhookEventSchema.index({ status: 1, nextRetryAt: 1 }); // retry processing
WebhookEventSchema.index({ eventType: 1, status: 1, createdAt: -1 }); // event analytics
WebhookEventSchema.index({ source: 1, eventType: 1, createdAt: -1 }); // source analytics
WebhookEventSchema.index({ paymentId: 1, eventType: 1, createdAt: -1 }); // payment event timeline
