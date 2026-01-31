import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ collection: 'points_conversion_rate', timestamps: true, versionKey: false })
export class PointsConversionRate extends Document {
  @Prop({ type: String, default: 'KWD', trim: true, uppercase: true })
  currency_code!: string;

  @Prop({ type: Number, required: true })
  earn_rate!: number;

  @Prop({ type: Boolean, default: true })
  is_active!: boolean;
}

export const PointsConversionRateSchema = SchemaFactory.createForClass(PointsConversionRate);
