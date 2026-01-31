import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type SystemNotificationDocument = HydratedDocument<SystemNotification>;

export enum RecipientType {
  ADMIN = 'admin',
  VENDOR = 'vendor',
  CLIENT = 'client',
}

export enum NotificationType {
  // Admin notifications
  NEW_USER_REGISTERED = 'new_user_registered',
  USER_VERIFIED = 'user_verified',
  NEW_VENDOR_REGISTERED = 'new_vendor_registered',
  VENDOR_VERIFIED = 'vendor_verified',
  NEW_KYC_UPLOADED = 'new_kyc_uploaded',
  NEW_PRODUCT_ADDED = 'new_product_added',
  NEW_ORDER_CREATED = 'new_order_created',
  ORDER_STATUS_UPDATED = 'order_status_updated',

  // Payment & Subscription Admin notifications
  VENDOR_PAYMENT_FAILURE = 'vendor_payment_failure',
  SUBSCRIPTION_EXPIRED = 'subscription_expired',
  HIGH_PAYMENT_ERROR_RATE = 'high_payment_error_rate',
  PAYMENT_VERIFICATION_FAILED = 'payment_verification_failed',
  BILLING_PROCESSOR_ERROR = 'billing_processor_error',

  // Vendor notifications
  ORDER_RECEIVED = 'order_received',
  ADMIN_BROADCAST_VENDOR = 'admin_broadcast_vendor',
  KYC_APPROVED = 'kyc_approved',

  // Vendor Payment & Subscription notifications
  PAYMENT_REQUIRED = 'payment_required',
  PAYMENT_FAILURE = 'payment_failure',
  PAYMENT_SUCCESS = 'payment_success',
  SUBSCRIPTION_RENEWED = 'subscription_renewed',
  SUBSCRIPTION_CANCELLED = 'subscription_cancelled',
  TRIAL_EXPIRING = 'trial_expiring',
  TRIAL_EXPIRED = 'trial_expired',

  // Client notifications
  ORDER_STATUS_CHANGED = 'order_status_changed',
  ADMIN_BROADCAST_CLIENT = 'admin_broadcast_client',
}

export enum NotificationPriority {
  LOW = 1,
  NORMAL = 2,
  HIGH = 3,
  URGENT = 4,
}

@Schema({
  collection: 'system_notifications',
  timestamps: true,
  versionKey: false,
})
export class SystemNotification {
  @Prop({
    type: String,
    enum: Object.values(RecipientType),
    required: true,
    index: true,
  })
  recipientType!: RecipientType;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    required: true,
    index: true,
  })
  recipientId!: Types.ObjectId;

  @Prop({
    type: String,
    enum: Object.values(NotificationType),
    required: true,
    index: true,
  })
  notificationType!: NotificationType;

  @Prop({ type: String, required: true, trim: true })
  title!: string;

  @Prop({ type: String, required: true, trim: true })
  message!: string;

  @Prop({ type: Boolean, default: false, index: true })
  isRead!: boolean;

  @Prop({ type: Date, default: null })
  readAt?: Date | null;

  // Related entity references
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'orders',
    default: null,
    sparse: true,
  })
  relatedOrderId?: Types.ObjectId | null;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'products',
    default: null,
    sparse: true,
  })
  relatedProductId?: Types.ObjectId | null;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'kyc',
    default: null,
    sparse: true,
  })
  relatedKycId?: Types.ObjectId | null;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'users',
    default: null,
    sparse: true,
  })
  relatedUserId?: Types.ObjectId | null;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'vendor_subscriptions',
    default: null,
    sparse: true,
  })
  relatedSubscriptionId?: Types.ObjectId | null;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'invoices',
    default: null,
    sparse: true,
  })
  relatedInvoiceId?: Types.ObjectId | null;

  // Flexible metadata for client applications
  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  metadata?: Record<string, unknown>;

  @Prop({
    type: Number,
    enum: [
      NotificationPriority.LOW,
      NotificationPriority.NORMAL,
      NotificationPriority.HIGH,
      NotificationPriority.URGENT,
    ],
    default: NotificationPriority.NORMAL,
  })
  priority!: NotificationPriority;
}

export const SystemNotificationSchema = SchemaFactory.createForClass(SystemNotification);

// Compound indexes for efficient queries
SystemNotificationSchema.index({ recipientType: 1, recipientId: 1, createdAt: -1 });
SystemNotificationSchema.index({ recipientType: 1, recipientId: 1, isRead: 1 });
SystemNotificationSchema.index({ notificationType: 1, createdAt: -1 });

// Sparse indexes for optional reference fields
SystemNotificationSchema.index({ relatedOrderId: 1 }, { sparse: true });
SystemNotificationSchema.index({ relatedProductId: 1 }, { sparse: true });
SystemNotificationSchema.index({ relatedKycId: 1 }, { sparse: true });
SystemNotificationSchema.index({ relatedUserId: 1 }, { sparse: true });
SystemNotificationSchema.index({ relatedSubscriptionId: 1 }, { sparse: true });
SystemNotificationSchema.index({ relatedInvoiceId: 1 }, { sparse: true });

// JSON transformation for API responses
SystemNotificationSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc: any, ret: any) => {
    if (ret._id != null) {
      ret.id = ret._id.toString();
    }
    delete ret._id;
    return ret;
  },
});
