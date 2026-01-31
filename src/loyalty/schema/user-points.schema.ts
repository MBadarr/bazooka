import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true })
export class UserPoints extends Document {
  @Prop({ required: true })
  userId!: string;

  @Prop({ default: 0 })
  totalPoints!: number;

  @Prop({ default: 0 })
  totalEarned!: number;

  @Prop({ default: 0 })
  totalRedeemed!: number;

  @Prop({ default: 0 })
  totalPurchased!: number;
}

export const UserPointsSchema = SchemaFactory.createForClass(UserPoints);
