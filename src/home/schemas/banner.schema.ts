import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

@Schema({ collection: 'banners', timestamps: true, versionKey: false })
export class Banner extends Document {
  @Prop({ required: true })
  title!: string;

  @Prop()
  arabicTitle?: string;

  @Prop()
  description?: string;

  @Prop()
  arabicDescription?: string;

  @Prop({ required: true })
  imageUrl!: string;

  @Prop({ required: true, type: Types.ObjectId })
  vendorId!: Types.ObjectId;

  @Prop({ default: false })
  newArrivals!: boolean;

  @Prop({ type: Types.ObjectId })
  promotionId?: Types.ObjectId;

  @Prop({ default: true })
  isActive!: boolean;

  @Prop({ required: true })
  bannerStartDate!: Date;

  @Prop({ required: true })
  bannerEndDate!: Date;

  @Prop()
  deletedAt?: Date;
}

export const BannerSchema = SchemaFactory.createForClass(Banner);

BannerSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: any) => {
    if (ret._id != null) ret.id = ret._id.toString();
    delete ret._id;
    return ret;
  },
});

export type BannerDocument = Banner & Document;
