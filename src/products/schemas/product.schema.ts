import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ProductDocument = HydratedDocument<Product>;

export enum ProductMeasurementUnit {
  PIECE = 'piece', // single unit
  PACK = 'pack', // bundle/pack
  BOX = 'box', // carton/box
  DOZEN = 'dozen', // 12 units

  GRAM = 'g',
  KILOGRAM = 'kg',
  MILLIGRAM = 'mg',

  LITER = 'l',
  MILLILITER = 'ml',

  METER = 'm',
  CENTIMETER = 'cm',
  MILLIMETER = 'mm',

  INCH = 'inch',
  FOOT = 'ft',

  SQUARE_METER = 'm2', // area
  CUBIC_METER = 'm3', // volume

  OTHER = 'other', // fallback/custom
}

export enum Currency {
  KWD = 'KWD',
}

export enum ProductStatus {
  PENDING = 'pending',
  REJECTED = 'rejected',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

@Schema({ collection: 'products', timestamps: true, versionKey: false })
export class Product {
  // Basic Info
  @Prop({ type: String, required: true, trim: true })
  title!: string;

  @Prop({ type: String, trim: true, required: true })
  arabicTitle!: string;

  @Prop({ type: String, unique: true, trim: true })
  slug?: string;

  @Prop({ type: Types.ObjectId, ref: 'vendors', required: true })
  vendorId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'users', required: true })
  userId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'categories', required: true })
  categoryId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  imageUrl!: string;

  @Prop({ type: [String] })
  productImagesUrls?: string[];

  @Prop({ type: Types.ObjectId, ref: 'subcategories' })
  subCategoryId?: Types.ObjectId;

  @Prop({ type: String, required: true })
  description!: string;

  @Prop({ type: String, trim: true, required: true })
  arabicDescription!: string;

  @Prop({ type: String, trim: true })
  admin_comments?: string;

  // Ratings
  @Prop({ type: Number, default: 0 })
  rating!: number;

  @Prop({ type: Number, default: 0 })
  totalRatings!: number;

  @Prop({ type: Number, default: 0 })
  totalSumRatings!: number;

  // Stock & Pricing
  @Prop({ type: Number, required: true })
  productQuantity!: number;

  @Prop({ type: String, required: true, enum: Object.values(ProductMeasurementUnit) })
  productMeasurementUnit!: ProductMeasurementUnit;

  @Prop({ type: Number, required: true })
  productPrice!: number;

  @Prop({ type: String, required: true, enum: Object.values(Currency) })
  currency!: Currency;

  @Prop({ type: Number })
  totalStock!: number;

  @Prop({ type: Boolean, default: false })
  isEnabledtotalStock!: boolean;

  @Prop({ type: Number })
  lowStockThreshold?: number;

  // Sale / Promotion
  @Prop({ type: Boolean, default: false })
  onSale!: boolean;

  @Prop({ type: Types.ObjectId, ref: 'promotions', default: null })
  promotionId?: Types.ObjectId;

  @Prop({ type: Boolean, default: false })
  isFeatured!: boolean;

  // Redeem / Gift system
  @Prop({ type: Number })
  orderPurchaseRedeemGiftPoint?: number;

  @Prop({ type: Number })
  productPricingRedeemPoint?: number;

  @Prop({ type: Number })
  earnedRedeemPoints?: number;

  @Prop({ type: Boolean, default: false })
  isProductAvailableOnRedeemPurchase?: boolean;

  @Prop({ type: Boolean, default: false })
  isPurchaseGivingRedeemGift?: boolean;

  // Extra Metadata
  @Prop({ type: [String] })
  tags?: string[];

  @Prop({ type: Object })
  metadata?: Record<string, string>;

  @Prop({ type: Array })
  variants?: any[];

  // Status
  @Prop({ type: String, enum: Object.values(ProductStatus), default: ProductStatus.PENDING })
  productStatus!: ProductStatus;

  @Prop({ type: Boolean, default: true })
  isActive!: boolean;

  @Prop({ type: Boolean, default: false })
  outOfStock!: boolean;

  @Prop({ type: Date })
  deletedAt?: Date;
}

export const ProductSchema = SchemaFactory.createForClass(Product);

// Pre-save hook to automatically set productStatus to 'active' when isActive is true
// But only if productStatus is not explicitly set to a non-active status (respect pending/rejected/inactive)
ProductSchema.pre('save', function (next) {
  if (this.isActive === true && this.productStatus !== ProductStatus.ACTIVE) {
    // Only auto-set to active if productStatus is not explicitly set to pending, rejected, or inactive
    // This allows products to be created with pending status even when isActive is true
    if (this.productStatus !== ProductStatus.PENDING && 
        this.productStatus !== ProductStatus.REJECTED && 
        this.productStatus !== ProductStatus.INACTIVE) {
      this.productStatus = ProductStatus.ACTIVE;
    }
  }
  next();
});

ProductSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: any) => {
    if (ret._id != null) ret.id = ret._id.toString();
    delete ret._id;

    // Ensure promotionId is always included, even if null
    if (ret.promotionId === undefined) {
      ret.promotionId = null;
    }

    return ret;
  },
});
