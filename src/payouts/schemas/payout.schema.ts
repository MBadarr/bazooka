import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export enum PayoutStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
}

export enum PayoutMethod {
  BANK_TRANSFER = 'Bank Transfer',
  DEBIT_CREDIT_CARD = 'Debit/Credit Card (Visa/Mastercard)',
  PAYPAL = 'PayPal',
  PAYONEER = 'Payoneer',
  WISE = 'Wise (TransferWise)',
  SKRILL_NETELLER = 'Skrill / Neteller',
  STRIPE_CONNECT = 'Stripe Connect / RazorpayX / Paymob',
  CRYPTO = 'Crypto (USDT, Bitcoin, Ethereum)',
  MOBILE_WALLET = 'Mobile Wallets (JazzCash, EasyPaisa, Cash App, Venmo)',
  CASH_PICKUP = 'Cash Pickup (Western Union, MoneyGram)',
}

@Schema({ collection: 'payouts', timestamps: true, versionKey: false })
export class Payout extends Document {
  @Prop({ type: String, required: true, trim: true })
  vendorName!: string;

  @Prop({ type: Types.ObjectId, ref: 'vendors', required: true })
  vendorId!: Types.ObjectId;

  @Prop({ type: Number })
  grossAmount?: number;

  @Prop({ type: Number })
  commission?: number;

  @Prop({ type: Number })
  netAmount?: number;

  @Prop({
    type: String,
    enum: Object.values(PayoutStatus),
    default: PayoutStatus.PENDING,
    required: true,
  })
  status!: PayoutStatus;

  @Prop({ type: String, trim: true })
  transactionId?: string;

  @Prop({ type: Number })
  processingFee?: number;

  @Prop({ type: String, enum: Object.values(PayoutMethod) })
  payoutMethod?: PayoutMethod;

  createdAt?: Date;
  updatedAt?: Date;
}

export const PayoutSchema = SchemaFactory.createForClass(Payout);

PayoutSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: any) => {
    if (ret._id != null) ret.id = ret._id.toString();
    delete ret._id;
    return ret;
  },
});
