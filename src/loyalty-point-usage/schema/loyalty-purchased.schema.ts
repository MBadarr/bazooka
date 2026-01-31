import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true, versionKey: false, collection: 'loyalty_points_transactions' })
export class LoyaltyPurchased extends Document {
  @Prop({ required: true })
  userId!: string;

  @Prop({ required: true })
  transactionId!: string;

  @Prop({ required: true })
  loyaltyPointsProductId!: string;

  @Prop({ required: true })
  points!: number; // Points purchased

  @Prop({ required: true })
  amount!: number; // Amount paid

  @Prop({ default: 'completed' })
  status!: string; // completed, pending, failed

  createdAt?: Date;
  updatedAt?: Date;
}

export const LoyaltyPurchasedSchema = SchemaFactory.createForClass(LoyaltyPurchased);

// Transform _id to id in JSON responses
LoyaltyPurchasedSchema.set('toJSON', {
  transform: (doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    return ret;
  },
});
