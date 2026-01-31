import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

@Schema({ collection: 'subcategories', timestamps: true, versionKey: false })
export class SubCategory extends Document {
  @Prop({ required: true })
  title!: string;

  @Prop()
  description?: string;

  @Prop()
  arabicTitle?: string;

  @Prop()
  arabicDescription?: string;

  @Prop({ type: Types.ObjectId, ref: 'categories', required: true })
  categoryId!: Types.ObjectId;

  @Prop({ required: false, unique: true, trim: true })
  slug?: string;

  @Prop({ default: true })
  isActive!: boolean;

  @Prop({ default: 0 })
  sortOrder!: number;

  @Prop({ type: Object, required: false })
  metadata?: Record<string, string>;
}

export const SubCategorySchema = SchemaFactory.createForClass(SubCategory);

SubCategorySchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: any) => {
    if (ret._id != null) ret.id = ret._id.toString();
    delete ret._id;
    return ret;
  },
});
