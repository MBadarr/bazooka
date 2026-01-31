import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type AdminKycConfigurationDocument = HydratedDocument<AdminKycConfiguration>;

@Schema({ collection: 'admin_kyc_configurations', timestamps: true, versionKey: false })
export class AdminKycConfiguration {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true, maxlength: 100 })
  title!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 100 })
  arabicTitle!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 500 })
  description!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 500 })
  arabicDescription!: string;

  @Prop({ type: Boolean, default: false })
  isRequired!: boolean;

  @Prop({ type: Boolean, default: true })
  isActive!: boolean;

  @Prop({ type: [String], default: [] })
  imageUrl!: string[];
}

export const AdminKycConfigurationSchema = SchemaFactory.createForClass(AdminKycConfiguration);

AdminKycConfigurationSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: any) => {
    if (ret._id != null) ret.id = ret._id.toString();
    delete ret._id;
    return ret;
  },
});
