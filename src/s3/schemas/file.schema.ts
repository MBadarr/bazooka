import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';

export type FileDocument = File & Document;

/**
 * Allowed entity types (target tables / modules).
 * Extend this enum with your app's modules: 'user', 'profile', 'product', 'order', etc.
 */
export enum FileEntityType {
  USER = 'user',
  PROFILE = 'profile',
  PRODUCT = 'product',
  ORDER = 'order',
  INVOICE = 'invoice',
  RECEIPT = 'receipt',
  CART = 'cart',
  CART_ITEM = 'cart_item',
  ADDRESS = 'address',
  SHIPPING_METHOD = 'shipping_method',
  PAYMENT_METHOD = 'payment_method',
  ORDER_STATUS = 'order_status',
  ORDER_ITEM = 'order_item',
  PRODUCT_CATEGORY = 'product_category',
  PRODUCT_TAG = 'product_tag',
  CATEGORIES = 'categories',
  TAGS = 'tags',
  PRODUCT_VARIANT = 'product_variant',
  PRODUCT_OPTION = 'product_option',
  PRODUCT_OPTION_VALUE = 'product_option_value',
  PRODUCT_OPTION_GROUP = 'product_option_group',
  PRODUCT_OPTION_GROUP_VALUE = 'product_option_group_value',
  PRODUCT_IMAGE = 'product_image',
  PRODUCT_VARIANT_IMAGE = 'product_variant_image',
  PRODUCT_VARIANT_OPTION_VALUE = 'product_variant_option_value',
  SUBCATEGORY = 'subcategories',
  KYC_VERIFICATION = 'kyc_verification',
  BANNER = 'banner',
  // add more as needed
}

/**
 * File usage/context values. Extend with more contexts your app needs.
 */
export enum FileUsage {
  AVATAR = 'avatar',
  PRODUCT_IMAGE = 'product_image',
  DOCUMENT = 'document',
  INVOICE_PDF = 'invoice_pdf',
  RECEIPT = 'receipt',
  ICON = 'icon',
  LOGO = 'logo',
  KYC = 'kyc',
  BANNER_IMAGE = 'banner-image',
  OTHER = 'other',
}

@Schema({
  collection: 'files',
  timestamps: true, // createdAt, updatedAt
  versionKey: false,
})
export class File {
  // bucket name (S3 bucket)
  @Prop({ type: String, required: true, trim: true })
  bucket!: string;

  // object key in the bucket (unique)
  @Prop({ type: String, required: true, trim: true, unique: true })
  key!: string;

  // original filename
  @Prop({ type: String, required: true, trim: true })
  filename!: string;

  // MIME content type
  @Prop({ type: String, required: true, trim: true })
  contentType!: string;

  // size in bytes (number)
  @Prop({ type: Number, required: true })
  size!: number;

  // etag from S3 / object store
  @Prop({ type: String, default: null })
  etag?: string | null;

  // optional checksum (client provided or computed)
  @Prop({ type: String, default: null })
  checksum?: string | null;

  // owner: user who uploaded (ObjectId referencing users collection) - nullable for system files
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', default: null, index: true })
  ownerId?: Types.ObjectId | null;

  // which entity/table this file is linked to; use enum values
  @Prop({ type: String, required: true, enum: Object.values(FileEntityType) })
  entityType!: FileEntityType | string;

  // the ID of the target row in the entityType table (string to support UUIDs or other id formats)
  @Prop({ type: String, required: true, trim: true, index: true })
  targetId!: string;

  // usage / context of the file (avatar, product_image, invoice_pdf, etc.)
  @Prop({
    type: String,
    required: true,
    enum: Object.values(FileUsage),
    default: FileUsage.OTHER,
    index: true,
  })
  usage!: FileUsage | string;

  // optional storage class (S3), ACL, or provider specific string
  @Prop({ type: String, default: null })
  storageClass?: string | null;

  // archived timestamp (when moved to cold storage), nullable
  @Prop({ type: Date, default: null })
  archivedAt?: Date | null;

  // expiration/retention: when to purge/archive this file; nullable
  @Prop({ type: Date, default: null, index: true })
  expiresAt?: Date | null;

  // soft-delete marker (we keep this separate so queries can explicitly filter)
  // Note: we keep deletedAt separate rather than using plugins so it's explicit.
  @Prop({ type: Date, default: null })
  deletedAt?: Date | null;

  // flexible metadata map (thumbnails, widths/heights, provider details)
  @Prop({ type: Map, of: String, default: {} })
  metadata?: Record<string, string> | null;
}

export const FileSchema = SchemaFactory.createForClass(File);

// indexes and compound indexes
FileSchema.index({ entityType: 1, targetId: 1 }, { name: 'IDX_FILE_ENTITY_TARGET' });
FileSchema.index({ ownerId: 1 }, { name: 'IDX_FILE_OWNER' });
FileSchema.index({ usage: 1 }, { name: 'IDX_FILE_USAGE' });
FileSchema.index({ expiresAt: 1 }, { name: 'IDX_FILE_EXPIRES_AT' });
// key unique created via property

// toJSON transform: expose `id` and remove `_id`, optionally remove internal fields
FileSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc: any, ret: any) => {
    ret.id = ret._id;
    delete ret._id;
    // if you want to hide checksum or etag from API responses in production, uncomment:
    // delete ret.checksum;
    return ret;
  },
});
