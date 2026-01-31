import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ReviewDocument = HydratedDocument<Review>;

@Schema({ collection: 'reviews', timestamps: true, versionKey: false })
export class Review {
  @Prop({ type: Types.ObjectId, ref: 'users', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'products', required: true, index: true })
  productId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'orders', required: true, index: true })
  orderId!: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true })
  comments!: string;

  @Prop({ type: Number, required: true, min: 1, max: 5 })
  rating!: number;
}

export const ReviewSchema = SchemaFactory.createForClass(Review);

// Create compound unique index for userId, productId, and orderId combination
ReviewSchema.index({ userId: 1, productId: 1, orderId: 1 }, { unique: true });

ReviewSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: any) => {
    if (ret._id != null) ret.id = ret._id.toString();
    delete ret._id;
    return ret;
  },
});
