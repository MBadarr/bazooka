import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type VendorDocument = HydratedDocument<Vendor>;

export enum VendorStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  REJECTED = 'rejected',
  SUSPENDED = 'suspended',
  INACTIVE = 'inactive',
}

@Schema({ collection: 'vendors', timestamps: true, versionKey: false })
export class Vendor {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'kyc', index: true })
  kyc_id?: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true, maxlength: 100 })
  title!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 100 })
  arabicTitle!: string;

  @Prop({ type: String, trim: true, maxlength: 500 })
  description?: string;

  @Prop({ type: String, trim: true, maxlength: 500 })
  arabicDescription?: string;

  @Prop({ type: String, trim: true })
  avatarUrl?: string;

  @Prop({ type: String, trim: true, maxlength: 20, unique: true, sparse: true })
  contactNum?: string;

  @Prop({ type: String, trim: true, maxlength: 50, unique: true, sparse: true })
  contactEmail?: string;

  @Prop({ type: String, trim: true, maxlength: 200 })
  businessAddress?: string;

  @Prop({ type: Number, min: 0, default: 0 })
  minimumOrderAmount?: number;

  @Prop({ type: [String], default: [] })
  businessCategories?: string[];

  @Prop({ type: Boolean, default: false })
  isFeatured?: boolean;

  @Prop({
    type: {
      monday: {
        isOpen: { type: Boolean, required: true },
        is24Hours: { type: Boolean },
        openTime: { type: String, maxlength: 10 },
        closeTime: { type: String, maxlength: 10 },
      },
      tuesday: {
        isOpen: { type: Boolean, required: true },
        is24Hours: { type: Boolean },
        openTime: { type: String, maxlength: 10 },
        closeTime: { type: String, maxlength: 10 },
      },
      wednesday: {
        isOpen: { type: Boolean, required: true },
        is24Hours: { type: Boolean },
        openTime: { type: String, maxlength: 10 },
        closeTime: { type: String, maxlength: 10 },
      },
      thursday: {
        isOpen: { type: Boolean, required: true },
        is24Hours: { type: Boolean },
        openTime: { type: String, maxlength: 10 },
        closeTime: { type: String, maxlength: 10 },
      },
      friday: {
        isOpen: { type: Boolean, required: true },
        is24Hours: { type: Boolean },
        openTime: { type: String, maxlength: 10 },
        closeTime: { type: String, maxlength: 10 },
      },
      saturday: {
        isOpen: { type: Boolean, required: true },
        is24Hours: { type: Boolean },
        openTime: { type: String, maxlength: 10 },
        closeTime: { type: String, maxlength: 10 },
      },
      sunday: {
        isOpen: { type: Boolean, required: true },
        is24Hours: { type: Boolean },
        openTime: { type: String, maxlength: 10 },
        closeTime: { type: String, maxlength: 10 },
      },
    },
  })
  businessHours?: {
    monday: { isOpen: boolean; is24Hours?: boolean; openTime?: string; closeTime?: string };
    tuesday: { isOpen: boolean; is24Hours?: boolean; openTime?: string; closeTime?: string };
    wednesday: { isOpen: boolean; is24Hours?: boolean; openTime?: string; closeTime?: string };
    thursday: { isOpen: boolean; is24Hours?: boolean; openTime?: string; closeTime?: string };
    friday: { isOpen: boolean; is24Hours?: boolean; openTime?: string; closeTime?: string };
    saturday: { isOpen: boolean; is24Hours?: boolean; openTime?: string; closeTime?: string };
    sunday: { isOpen: boolean; is24Hours?: boolean; openTime?: string; closeTime?: string };
  };

  @Prop({ type: Number, min: 0, max: 5, default: 0 })
  rating!: number;

  @Prop({ type: Number, default: 0 })
  totalRatings!: number;

  @Prop({ type: Number, default: 0 })
  totalSumRatings!: number;

  @Prop({
    type: String,
    enum: Object.values(VendorStatus),
    default: VendorStatus.PENDING,
    index: true,
  })
  status!: VendorStatus;
}

export const VendorSchema = SchemaFactory.createForClass(Vendor);

VendorSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: any) => {
    if (ret._id != null) ret.id = ret._id.toString();
    delete ret._id;
    return ret;
  },
});
