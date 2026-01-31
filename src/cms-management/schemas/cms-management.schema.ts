import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type CmsManagementDocument = HydratedDocument<CmsManagement>;

@Schema({
  collection: 'cms_management',
  timestamps: true,
  versionKey: false,
})
export class CmsManagement {
  @Prop({ type: String, required: true, trim: true })
  title!: string;

  @Prop({ type: String, required: true, trim: true })
  arabic_title!: string;

  @Prop({ type: String, required: true, trim: true })
  description!: string;

  @Prop({ type: String, required: true, trim: true })
  arabic_description!: string;

  @Prop({ type: Number, required: true })
  version!: number;
}

export const CmsManagementSchema = SchemaFactory.createForClass(CmsManagement);

CmsManagementSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: any) => {
    if (ret._id != null) {
      ret.id = ret._id.toString();
    }
    delete ret._id;
    return ret;
  },
});
