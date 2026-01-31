import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export enum DiscountType {
  PERCENTAGE = 'PERCENTAGE',
}

export enum PromotionTargetType {
  PRODUCT = 'PRODUCT',
  CATEGORY = 'CATEGORY',
  SUBCATEGORY = 'SUBCATEGORY',
  VENDOR = 'VENDOR',
  CART = 'CART',
}

export enum PromotionType {
  FLASH_SALE = 'FLASH_SALE',
  SEASONAL_SALE = 'SEASONAL_SALE',
  SPECIAL_OFFERS = 'SPECIAL_OFFERS',
  FRESH_DEALS = 'FRESH_DEALS',
}

@Schema({ collection: 'promotions', timestamps: true, versionKey: false })
export class PromotionTarget {
  @Prop({ enum: PromotionTargetType, required: true })
  targetType!: PromotionTargetType;

  @Prop({ type: Types.ObjectId, required: true })
  targetId!: Types.ObjectId;
}

@Schema({ timestamps: true })
export class Promotion extends Document {
  @Prop({ required: true })
  title!: string;

  @Prop()
  arabicTitle?: string;

  @Prop()
  description?: string;

  @Prop()
  arabicDescription?: string;

  @Prop()
  userId?: string;

  @Prop({ required: true })
  vendorId!: string;

  @Prop({ enum: DiscountType, required: true })
  discountType!: DiscountType;

  @Prop({ required: true })
  discountValue!: number;

  @Prop({ type: [PromotionTarget], required: false })
  targets?: PromotionTarget[];

  @Prop({ default: false })
  stackable?: boolean;

  @Prop()
  minOrderAmountCents?: number;

  @Prop({ default: 0 })
  priority!: number;

  @Prop({ required: true })
  promotionStartAt!: Date;

  @Prop({ required: true })
  promotionEndAt!: Date;

  @Prop({ default: true })
  isActive!: boolean;

  @Prop({ required: true, enum: PromotionType })
  promotionType!: PromotionType;

  @Prop({ type: Object })
  metadata?: Record<string, string>;

  @Prop()
  deletedAt?: Date;
}

export const PromotionSchema = SchemaFactory.createForClass(Promotion);

PromotionSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: any) => {
    if (ret._id != null) ret.id = ret._id.toString();
    delete ret._id;
    return ret;
  },
});

export type PromotionDocument = Promotion & Document;
