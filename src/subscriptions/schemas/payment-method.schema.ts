import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { ApiProperty } from '@nestjs/swagger';

export type PaymentMethodDocument = PaymentMethod & Document;

@Schema({
  collection: 'payment_methods',
  timestamps: true,
  versionKey: false,
})
export class PaymentMethod {
  @ApiProperty({ description: 'Vendor user ID' })
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  })
  vendor_id!: string;

  @ApiProperty({
    description: 'Payment method type',
    enum: ['credit_card', 'debit_card', 'bank_transfer', 'digital_wallet'],
  })
  @Prop({
    type: String,
    enum: ['credit_card', 'debit_card', 'bank_transfer', 'digital_wallet'],
    required: true,
    index: true,
  })
  type!: string;

  @ApiProperty({ description: 'MyFatoorah payment method ID' })
  @Prop({
    type: String,
    required: true,
    trim: true,
    index: true,
  })
  myfatoorah_payment_method_id!: string;

  @ApiProperty({ description: 'Whether this is the default payment method' })
  @Prop({ type: Boolean, default: false, index: true })
  is_default!: boolean;

  @ApiProperty({ description: 'Payment method status' })
  @Prop({
    type: String,
    enum: ['active', 'inactive', 'expired', 'failed'],
    default: 'active',
    index: true,
  })
  status!: string;

  @ApiProperty({ description: 'Card details for card payments' })
  @Prop({
    type: {
      last_four: {
        type: String,
        required: true,
        validate: {
          validator: function (value: string) {
            return /^\d{4}$/.test(value);
          },
          message: 'Last four digits must be exactly 4 digits',
        },
      },
      brand: {
        type: String,
        required: true,
        enum: ['visa', 'mastercard', 'amex', 'discover', 'other'],
      },
      exp_month: {
        type: Number,
        required: true,
        min: 1,
        max: 12,
      },
      exp_year: {
        type: Number,
        required: true,
        validate: {
          validator: function (value: number) {
            const currentYear = new Date().getFullYear();
            return value >= currentYear && value <= currentYear + 20;
          },
          message: 'Expiry year must be between current year and 20 years from now',
        },
      },
      holder_name: { type: String, trim: true },
    },
    _id: false,
    required: function () {
      return (this as any).type === 'credit_card' || (this as any).type === 'debit_card';
    },
  })
  card_details?: {
    last_four: string;
    brand: string;
    exp_month: number;
    exp_year: number;
    holder_name?: string;
  };

  @ApiProperty({ description: 'Bank account details for bank transfers' })
  @Prop({
    type: {
      bank_name: { type: String, required: true, trim: true },
      account_holder: { type: String, required: true, trim: true },
      account_number_last_four: {
        type: String,
        required: true,
        validate: {
          validator: function (value: string) {
            return /^\d{4}$/.test(value);
          },
          message: 'Account number last four must be exactly 4 digits',
        },
      },
      routing_number: { type: String, trim: true },
    },
    _id: false,
    required: function () {
      return (this as any).type === 'bank_transfer';
    },
  })
  bank_details?: {
    bank_name: string;
    account_holder: string;
    account_number_last_four: string;
    routing_number?: string;
  };

  @ApiProperty({ description: 'Digital wallet details' })
  @Prop({
    type: {
      wallet_type: {
        type: String,
        required: true,
        enum: ['apple_pay', 'google_pay', 'samsung_pay', 'paypal', 'other'],
      },
      wallet_id: { type: String, required: true, trim: true },
      email: { type: String, trim: true, lowercase: true },
    },
    _id: false,
    required: function () {
      return (this as any).type === 'digital_wallet';
    },
  })
  wallet_details?: {
    wallet_type: string;
    wallet_id: string;
    email?: string;
  };

  @ApiProperty({ description: 'Billing address for the payment method' })
  @Prop({
    type: {
      street: { type: String, trim: true },
      city: { type: String, trim: true },
      state: { type: String, trim: true },
      postal_code: { type: String, trim: true },
      country: { type: String, trim: true, default: 'KW' },
    },
    _id: false,
  })
  billing_address?: {
    street?: string;
    city?: string;
    state?: string;
    postal_code?: string;
    country?: string;
  };

  @ApiProperty({ description: 'Last successful transaction date' })
  @Prop({ type: Date })
  last_used_at?: Date;

  @ApiProperty({ description: 'Number of failed transactions' })
  @Prop({
    type: Number,
    default: 0,
    min: 0,
    max: [10, 'Failed transaction count cannot exceed 10'],
  })
  failed_transaction_count!: number;

  @ApiProperty({ description: 'MyFatoorah payment token for recurring payments' })
  @Prop({ type: String, trim: true, index: true })
  myfatoorah_token?: string;

  @ApiProperty({ description: 'MyFatoorah token ID' })
  @Prop({ type: String, trim: true, index: true })
  myfatoorah_token_id?: string;

  @ApiProperty({ description: 'Additional payment method metadata' })
  @Prop({ type: MongooseSchema.Types.Mixed })
  metadata?: Record<string, unknown>;

  @ApiProperty({ description: 'User who created this payment method' })
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  created_by!: string;

  @ApiProperty({ description: 'User who last updated this payment method' })
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  updated_by?: string;

  @ApiProperty({ description: 'Creation timestamp' })
  createdAt?: Date;

  @ApiProperty({ description: 'Last update timestamp' })
  updatedAt?: Date;
}

export const PaymentMethodSchema = SchemaFactory.createForClass(PaymentMethod);

// Indexes for performance optimization
PaymentMethodSchema.index({ vendor_id: 1, status: 1 });
PaymentMethodSchema.index({ vendor_id: 1, is_default: 1 });
PaymentMethodSchema.index({ myfatoorah_payment_method_id: 1 }, { unique: true });
PaymentMethodSchema.index({ type: 1, status: 1 });
PaymentMethodSchema.index({ 'card_details.exp_year': 1, 'card_details.exp_month': 1 });

// Ensure only one default payment method per vendor
PaymentMethodSchema.index(
  { vendor_id: 1, is_default: 1 },
  {
    unique: true,
    partialFilterExpression: { is_default: true },
  }
);

// Pre-save middleware for business logic
PaymentMethodSchema.pre('save', function (next) {
  const paymentMethod = this as PaymentMethodDocument;

  // Check if card is expired
  if (
    paymentMethod.card_details &&
    (paymentMethod.isModified('card_details.exp_year') ||
      paymentMethod.isModified('card_details.exp_month'))
  ) {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;

    if (
      paymentMethod.card_details.exp_year < currentYear ||
      (paymentMethod.card_details.exp_year === currentYear &&
        paymentMethod.card_details.exp_month < currentMonth)
    ) {
      paymentMethod.status = 'expired';
    }
  }

  // Reset failed transaction count when status becomes active
  if (paymentMethod.isModified('status') && paymentMethod.status === 'active') {
    paymentMethod.failed_transaction_count = 0;
  }

  // Set status to failed if too many failed transactions
  if (
    paymentMethod.isModified('failed_transaction_count') &&
    paymentMethod.failed_transaction_count >= 5
  ) {
    paymentMethod.status = 'failed';
  }

  next();
});

// Transform _id to id in JSON output
PaymentMethodSchema.set('toJSON', {
  transform: function (doc, ret) {
    (ret as any).id = ret._id;
    delete (ret as any)._id;
    delete (ret as any).__v;
    return ret;
  },
});

// Virtual for checking if payment method is expired
PaymentMethodSchema.virtual('is_expired').get(function () {
  if (!this.card_details) return false;

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  return (
    this.card_details.exp_year < currentYear ||
    (this.card_details.exp_year === currentYear && this.card_details.exp_month < currentMonth)
  );
});

// Virtual for display name
PaymentMethodSchema.virtual('display_name').get(function () {
  if (this.card_details) {
    return `${this.card_details.brand.toUpperCase()} ****${this.card_details.last_four}`;
  }

  if (this.bank_details) {
    return `${this.bank_details.bank_name} ****${this.bank_details.account_number_last_four}`;
  }

  if (this.wallet_details) {
    return `${this.wallet_details.wallet_type.replace('_', ' ').toUpperCase()}`;
  }

  return this.type.replace('_', ' ').toUpperCase();
});
