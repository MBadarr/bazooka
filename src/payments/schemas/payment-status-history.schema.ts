import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { PaymentStatus } from './payment.schema';

export type PaymentStatusHistoryDocument = HydratedDocument<PaymentStatusHistory>;

export enum PaymentEventType {
  STATUS_CHANGE = 'status_change',
  WEBHOOK_RECEIVED = 'webhook_received',
  RECONCILIATION = 'reconciliation',
  RETRY_ATTEMPT = 'retry_attempt',
  REFUND_INITIATED = 'refund_initiated',
  REFUND_COMPLETED = 'refund_completed',
  MANUAL_UPDATE = 'manual_update',
  SYSTEM_UPDATE = 'system_update',
}

export enum PaymentEventSource {
  WEBHOOK = 'webhook',
  API_CALL = 'api_call',
  RECONCILIATION_JOB = 'reconciliation_job',
  MANUAL_ADMIN = 'manual_admin',
  SYSTEM_PROCESS = 'system_process',
  CUSTOMER_ACTION = 'customer_action',
}

@Schema({ collection: 'payment_status_history', timestamps: true })
export class PaymentStatusHistory {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'payments', required: true, index: true })
  paymentId!: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'orders', required: true, index: true })
  orderId!: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users', required: true, index: true })
  customerId!: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(PaymentEventType), required: true, index: true })
  eventType!: PaymentEventType;

  @Prop({ type: String, enum: Object.values(PaymentEventSource), required: true })
  eventSource!: PaymentEventSource;

  @Prop({ type: String, enum: Object.values(PaymentStatus), default: null })
  previousStatus?: PaymentStatus | null;

  @Prop({ type: String, enum: Object.values(PaymentStatus), required: true, index: true })
  newStatus!: PaymentStatus;

  @Prop({ type: Number, required: true })
  amountCents!: number; // payment amount at time of event

  @Prop({ type: String, required: true, default: 'KWD' })
  currency!: string;

  @Prop({ type: String, default: null })
  reason?: string | null; // reason for status change

  @Prop({ type: String, default: null })
  description?: string | null; // detailed description

  @Prop({ type: String, default: null })
  triggeredBy?: string | null; // user ID, system, webhook, etc.

  @Prop({ type: String, default: null })
  externalTransactionId?: string | null; // MyFatoorah transaction ID

  @Prop({ type: String, default: null })
  webhookEventId?: string | null; // webhook event identifier

  @Prop({ type: Date, required: true, default: Date.now, index: true })
  eventTimestamp!: Date;

  @Prop({ type: Number, default: null })
  processingTimeMs?: number | null; // time taken to process event

  @Prop({ type: Boolean, default: false })
  isSuccessful!: boolean; // whether the event was processed successfully

  @Prop({ type: String, default: null })
  errorMessage?: string | null; // error message if event failed

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  eventData?: Record<string, any>; // additional event-specific data

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  gatewayResponse?: Record<string, any>; // raw gateway response

  @Prop({ type: String, default: null })
  ipAddress?: string | null; // IP address of request origin

  @Prop({ type: String, default: null })
  userAgent?: string | null; // user agent if applicable

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  metadata?: Record<string, any>; // flexible metadata
}

export const PaymentStatusHistorySchema = SchemaFactory.createForClass(PaymentStatusHistory);

// Comprehensive Indexes for Performance and Analytics
PaymentStatusHistorySchema.index({ paymentId: 1, eventTimestamp: -1 }); // payment event timeline
PaymentStatusHistorySchema.index({ orderId: 1, eventTimestamp: -1 }); // order payment events
PaymentStatusHistorySchema.index({ customerId: 1, eventTimestamp: -1 }); // customer payment events
PaymentStatusHistorySchema.index({ eventType: 1, eventTimestamp: -1 }); // event type analytics
PaymentStatusHistorySchema.index({ newStatus: 1, eventTimestamp: -1 }); // status analytics
PaymentStatusHistorySchema.index({ eventSource: 1, eventTimestamp: -1 }); // source analytics
PaymentStatusHistorySchema.index({ isSuccessful: 1, eventTimestamp: -1 }); // success rate tracking
PaymentStatusHistorySchema.index({ webhookEventId: 1 }); // webhook deduplication
PaymentStatusHistorySchema.index({ externalTransactionId: 1 }); // external transaction lookup

// Compound indexes for complex analytics
PaymentStatusHistorySchema.index({ eventType: 1, newStatus: 1, eventTimestamp: -1 });
PaymentStatusHistorySchema.index({ customerId: 1, newStatus: 1, eventTimestamp: -1 });
PaymentStatusHistorySchema.index({ eventSource: 1, isSuccessful: 1, eventTimestamp: -1 });
PaymentStatusHistorySchema.index({ paymentId: 1, eventType: 1, eventTimestamp: -1 });
