import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type GeneralSettingsDocument = HydratedDocument<GeneralSettings>;

@Schema({
  collection: 'general_settings',
  timestamps: true,
  versionKey: false,
})
export class GeneralSettings {
  @Prop({ type: String, required: true, trim: true, maxlength: 100 })
  name!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 100 })
  email!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 20 })
  phone!: string;

  @Prop({ type: Boolean, required: true, default: false })
  maintenance_mode!: boolean;
}

export const GeneralSettingsSchema = SchemaFactory.createForClass(GeneralSettings);

GeneralSettingsSchema.set('toJSON', {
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
