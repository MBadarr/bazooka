import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { ApiProperty } from '@nestjs/swagger';

export type SubscriptionAuditLogDocument = SubscriptionAuditLog & Document;

@Schema({
  collection: 'subscription_audit_logs',
  timestamps: true,
  versionKey: false,
})
export class SubscriptionAuditLog {
  @ApiProperty({ description: 'Related subscription ID' })
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'VendorSubscription',
    index: true,
  })
  subscription_id?: string;

  @ApiProperty({ description: 'Related invoice ID' })
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Invoice',
    index: true,
  })
  invoice_id?: string;

  @ApiProperty({ description: 'Related payment method ID' })
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'PaymentMethod',
    index: true,
  })
  payment_method_id?: string;

  @ApiProperty({ description: 'Vendor user ID' })
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  })
  vendor_id!: string;

  @ApiProperty({
    description: 'Action performed',
    enum: [
      'subscription_created',
      'subscription_activated',
      'subscription_canceled',
      'subscription_reactivated',
      'subscription_paused',
      'subscription_resumed',
      'plan_upgraded',
      'plan_downgraded',
      'billing_cycle_changed',
      'payment_succeeded',
      'payment_failed',
      'payment_retried',
      'invoice_created',
      'invoice_paid',
      'invoice_voided',
      'invoice_refunded',
      'payment_method_added',
      'payment_method_updated',
      'payment_method_removed',
      'trial_started',
      'trial_ended',
      'grace_period_started',
      'grace_period_ended',
      'webhook_received',
      'admin_action',
      'system_action',
    ],
  })
  @Prop({
    type: String,
    enum: [
      'subscription_created',
      'subscription_activated',
      'subscription_canceled',
      'subscription_reactivated',
      'subscription_paused',
      'subscription_resumed',
      'plan_upgraded',
      'plan_downgraded',
      'billing_cycle_changed',
      'payment_succeeded',
      'payment_failed',
      'payment_retried',
      'invoice_created',
      'invoice_paid',
      'invoice_voided',
      'invoice_refunded',
      'payment_method_added',
      'payment_method_updated',
      'payment_method_removed',
      'trial_started',
      'trial_ended',
      'grace_period_started',
      'grace_period_ended',
      'webhook_received',
      'admin_action',
      'system_action',
    ],
    required: true,
    index: true,
  })
  action!: string;

  @ApiProperty({ description: 'Human-readable description of the action' })
  @Prop({ required: true, trim: true })
  description!: string;

  @ApiProperty({ description: 'User who performed the action' })
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', index: true })
  performed_by?: string;

  @ApiProperty({ description: 'Source of the action (admin, vendor, system, webhook)' })
  @Prop({
    type: String,
    enum: ['admin', 'vendor', 'system', 'webhook', 'api'],
    required: true,
    index: true,
  })
  source!: string;

  @ApiProperty({ description: 'IP address of the action performer' })
  @Prop({ type: String, trim: true })
  ip_address?: string;

  @ApiProperty({ description: 'User agent of the action performer' })
  @Prop({ type: String, trim: true })
  user_agent?: string;

  @ApiProperty({ description: 'Previous state before the action' })
  @Prop({ type: MongooseSchema.Types.Mixed })
  previous_state?: Record<string, unknown>;

  @ApiProperty({ description: 'New state after the action' })
  @Prop({ type: MongooseSchema.Types.Mixed })
  new_state?: Record<string, unknown>;

  @ApiProperty({ description: 'Changes made during the action' })
  @Prop({ type: MongooseSchema.Types.Mixed })
  changes?: Record<string, unknown>;

  @ApiProperty({ description: 'Additional context or metadata' })
  @Prop({ type: MongooseSchema.Types.Mixed })
  metadata?: Record<string, unknown>;

  @ApiProperty({ description: 'Error details if action failed' })
  @Prop({
    type: {
      code: { type: String, trim: true },
      message: { type: String, trim: true },
      stack: { type: String, trim: true },
      details: { type: MongooseSchema.Types.Mixed },
    },
    _id: false,
  })
  error?: {
    code?: string;
    message?: string;
    stack?: string;
    details?: Record<string, unknown>;
  };

  @ApiProperty({ description: 'Whether the action was successful' })
  @Prop({ type: Boolean, default: true, index: true })
  success!: boolean;

  @ApiProperty({ description: 'Duration of the action in milliseconds' })
  @Prop({ type: Number, min: 0 })
  duration_ms?: number;

  @ApiProperty({ description: 'External reference ID (e.g., MyFatoorah transaction ID)' })
  @Prop({ type: String, trim: true, index: true })
  external_reference_id?: string;

  @ApiProperty({ description: 'Session ID for tracking related actions' })
  @Prop({ type: String, trim: true, index: true })
  session_id?: string;

  @ApiProperty({ description: 'Request ID for tracing' })
  @Prop({ type: String, trim: true, index: true })
  request_id?: string;

  @ApiProperty({ description: 'Creation timestamp' })
  createdAt?: Date;

  @ApiProperty({ description: 'Last update timestamp' })
  updatedAt?: Date;
}

export const SubscriptionAuditLogSchema = SchemaFactory.createForClass(SubscriptionAuditLog);

// Indexes for performance optimization and compliance
SubscriptionAuditLogSchema.index({ vendor_id: 1, createdAt: -1 });
SubscriptionAuditLogSchema.index({ subscription_id: 1, createdAt: -1 });
SubscriptionAuditLogSchema.index({ action: 1, createdAt: -1 });
SubscriptionAuditLogSchema.index({ source: 1, createdAt: -1 });
SubscriptionAuditLogSchema.index({ success: 1, createdAt: -1 });
SubscriptionAuditLogSchema.index({ external_reference_id: 1 });
SubscriptionAuditLogSchema.index({ session_id: 1, createdAt: -1 });
SubscriptionAuditLogSchema.index({ request_id: 1 });

// Compound indexes for common queries
SubscriptionAuditLogSchema.index({ vendor_id: 1, action: 1, createdAt: -1 });
SubscriptionAuditLogSchema.index({ subscription_id: 1, action: 1, createdAt: -1 });

// TTL index for automatic cleanup (keep logs for 7 years for compliance)
SubscriptionAuditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 365 * 24 * 60 * 60 });

// Pre-save middleware for business logic
SubscriptionAuditLogSchema.pre('save', function (next) {
  const auditLog = this as SubscriptionAuditLogDocument;

  // Generate session ID if not provided
  if (auditLog.isNew && !auditLog.session_id) {
    auditLog.session_id = `session_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  }

  // Generate request ID if not provided
  if (auditLog.isNew && !auditLog.request_id) {
    auditLog.request_id = `req_${Date.now()}_${Math.random().toString(36).substring(2, 12)}`;
  }

  next();
});

// Transform _id to id in JSON output
SubscriptionAuditLogSchema.set('toJSON', {
  transform: function (doc, ret) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const transformed = ret as any;
    transformed.id = transformed._id;
    delete transformed._id;
    delete transformed.__v;
    return transformed;
  },
});

// Static method for creating audit logs
SubscriptionAuditLogSchema.statics.createLog = function (logData: Partial<SubscriptionAuditLog>) {
  return new this({
    ...logData,
    createdAt: new Date(),
  });
};

// Virtual for formatted timestamp
SubscriptionAuditLogSchema.virtual('formatted_timestamp').get(function () {
  return this.createdAt?.toISOString();
});

// Virtual for action category
SubscriptionAuditLogSchema.virtual('action_category').get(function () {
  const action = this.action;

  if (action.includes('subscription_')) return 'subscription';
  if (action.includes('plan_')) return 'plan';
  if (action.includes('payment_')) return 'payment';
  if (action.includes('invoice_')) return 'invoice';
  if (action.includes('payment_method_')) return 'payment_method';
  if (action.includes('trial_')) return 'trial';
  if (action.includes('grace_period_')) return 'grace_period';
  if (action === 'webhook_received') return 'webhook';
  if (action === 'admin_action') return 'admin';
  if (action === 'system_action') return 'system';

  return 'other';
});
