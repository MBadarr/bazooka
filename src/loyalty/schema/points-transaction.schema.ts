import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true })
export class UserPointsHistory extends Document {
  @Prop({ required: true })
  userId!: string;

  @Prop({ required: true })
  type!: 'earned' | 'redeemed' | 'purchased';

  @Prop({ required: true })
  points!: number;

  @Prop()
  description?: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const UserPointsHistorySchema = SchemaFactory.createForClass(UserPointsHistory);
