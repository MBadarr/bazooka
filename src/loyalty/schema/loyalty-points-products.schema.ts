import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true, versionKey: false })
export class LoyaltyPointsProduct extends Document {
  @Prop({ required: true })
  amount!: number; // Amount in currency (e.g., KD)

  @Prop({ required: true })
  points!: number; // Points to be awarded

  @Prop({ default: 0 })
  discountPercentage?: number; // Discount percentage (e.g., 10% for bulk purchases)

  @Prop({ default: true })
  isActive!: boolean; // Whether this product is currently available

  @Prop()
  description?: string; // Optional description

  @Prop({ default: 0 })
  sortOrder?: number; // For ordering products in UI

  createdAt?: Date;
  updatedAt?: Date;
}

export const LoyaltyPointsProductSchema = SchemaFactory.createForClass(LoyaltyPointsProduct);

// Transform _id to id in JSON responses
LoyaltyPointsProductSchema.set('toJSON', {
  transform: (doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    return ret;
  },
});
