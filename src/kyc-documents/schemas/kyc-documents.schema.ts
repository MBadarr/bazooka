import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type KycDocumentsDocument = HydratedDocument<KycDocuments>;

export enum KycDocumentsStatus {
  APPROVED = 'approved',
  REJECTED = 'rejected',
  UNDER_REVIEW = 'under_review',
}

@Schema({ collection: 'kyc_documents', timestamps: true, versionKey: false })
export class KycDocuments {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'admin_kyc_configurations',
    required: true,
    index: true,
  })
  admin_kyc_id!: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'kyc', required: true, index: true })
  kyc_id!: Types.ObjectId;

  @Prop({ type: [String], default: [] })
  documents_urls!: string[];

  @Prop({
    type: String,
    enum: Object.values(KycDocumentsStatus),
    default: KycDocumentsStatus.UNDER_REVIEW,
    index: true,
  })
  status!: KycDocumentsStatus;

  @Prop({ type: String, maxlength: 1000 })
  vendor_comments?: string;

  @Prop({ type: String, maxlength: 1000 })
  admin_comments?: string;
}

export const KycDocumentsSchema = SchemaFactory.createForClass(KycDocuments);

KycDocumentsSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: any) => {
    if (ret._id != null) ret.id = ret._id.toString();
    delete ret._id;
    return ret;
  },
});
