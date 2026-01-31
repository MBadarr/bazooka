import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

@Schema({ timestamps: true })
export class Favourite extends Document {
  @Prop({ type: Types.ObjectId, ref: 'users', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'products', required: true, index: true })
  productId!: Types.ObjectId;
}

export const FavouriteSchema = SchemaFactory.createForClass(Favourite);
