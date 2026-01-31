import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type CouponUsageDocument = HydratedDocument<CouponUsage>;

@Schema({ collection: 'coupon_usages', timestamps: true, versionKey: false })
export class CouponUsage {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'coupons', required: true, index: true })
  couponId!: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, required: true, index: true })
  couponCode!: string;

  @Prop({ type: Number, default: 1 })
  usageCount!: number;

  @Prop({ type: Number, default: 0 })
  totalDiscountAmount!: number;

  @Prop({ type: Date, default: Date.now })
  lastUsedAt!: Date;
}

export const CouponUsageSchema = SchemaFactory.createForClass(CouponUsage);

// Compound index for efficient queries
CouponUsageSchema.index({ couponId: 1, userId: 1 }, { unique: true });
CouponUsageSchema.index({ userId: 1, couponCode: 1 });

CouponUsageSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: any) => {
    if (ret._id != null) ret.id = ret._id.toString();
    delete ret._id;
    return ret;
  },
});
