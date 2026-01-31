import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type PayoutPoliciesDocument = HydratedDocument<PayoutPolicies>;

export enum PayoutFrequency {
  Daily = 'Daily',
  Weekly = 'Weekly',
  BiWeekly = 'Bi-weekly',
  Monthly = 'Monthly',
}

@Schema({
  collection: 'payout_policies',
  timestamps: true,
  versionKey: false,
})
export class PayoutPolicies {
  @Prop({ type: Number, required: true })
  default_commission_rate!: number;

  @Prop({ type: Number, required: true })
  processing_fee!: number;

  @Prop({
    type: String,
    enum: Object.values(PayoutFrequency),
    required: true,
  })
  payout_frequency!: PayoutFrequency;
}

export const PayoutPoliciesSchema = SchemaFactory.createForClass(PayoutPolicies);

PayoutPoliciesSchema.set('toJSON', {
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
