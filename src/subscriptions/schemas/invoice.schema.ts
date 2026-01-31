import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { ApiProperty } from '@nestjs/swagger';

export type InvoiceDocument = Invoice & Document;

@Schema({
  collection: 'invoices',
  timestamps: true,
  versionKey: false,
})
export class Invoice {
  @ApiProperty({ description: 'Unique invoice number' })
  @Prop({
    required: true,
    unique: true,
    trim: true,
    uppercase: true,
  })
  invoice_number!: string;

  @ApiProperty({ description: 'Associated vendor subscription ID' })
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'VendorSubscription',
    index: true,
  })
  vendor_subscription_id?: string;

  @ApiProperty({ description: 'Vendor user ID' })
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  })
  vendor_id!: string;

  @ApiProperty({ description: 'Subscription plan ID' })
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'SubscriptionPlan',
    required: true,
    index: true,
  })
  plan_id!: string;

  @ApiProperty({ description: 'Subtotal amount before tax and discounts' })
  @Prop({
    required: true,
    type: Number,
    min: [0, 'Subtotal must be non-negative'],
  })
  amount_subtotal!: number;

  @ApiProperty({ description: 'Tax amount' })
  @Prop({
    required: true,
    type: Number,
    min: [0, 'Tax amount must be non-negative'],
    default: 0,
  })
  amount_tax!: number;

  @ApiProperty({ description: 'Discount amount applied' })
  @Prop({
    required: true,
    type: Number,
    min: [0, 'Discount amount must be non-negative'],
    default: 0,
  })
  amount_discount!: number;

  @ApiProperty({ description: 'Total amount after tax and discounts' })
  @Prop({
    required: true,
    type: Number,
    min: [0, 'Total amount must be non-negative'],
  })
  amount_total!: number;

  @ApiProperty({ description: 'Amount actually paid' })
  @Prop({
    required: true,
    type: Number,
    min: [0, 'Paid amount must be non-negative'],
    default: 0,
  })
  amount_paid!: number;

  @ApiProperty({ description: 'Amount refunded' })
  @Prop({
    type: Number,
    min: [0, 'Refunded amount must be non-negative'],
    default: 0,
  })
  amount_refunded?: number;

  @ApiProperty({ description: 'Currency code' })
  @Prop({ default: 'KWD', enum: ['KWD'] })
  currency!: string;

  @ApiProperty({
    description: 'Invoice status',
    enum: ['draft', 'open', 'paid', 'void', 'refunded', 'partially_refunded'],
  })
  @Prop({
    type: String,
    enum: ['draft', 'open', 'paid', 'void', 'refunded', 'partially_refunded'],
    default: 'draft',
    index: true,
  })
  status!: string;

  @ApiProperty({ description: 'Billing period start date' })
  @Prop({ required: true, type: Date, index: true })
  billing_period_start!: Date;

  @ApiProperty({ description: 'Billing period end date' })
  @Prop({ required: true, type: Date, index: true })
  billing_period_end!: Date;

  @ApiProperty({ description: 'Invoice due date' })
  @Prop({ required: true, type: Date, index: true })
  due_date!: Date;

  @ApiProperty({ description: 'Date when invoice was paid' })
  @Prop({ type: Date })
  paid_at?: Date;

  @ApiProperty({ description: 'Date when invoice was voided' })
  @Prop({ type: Date })
  voided_at?: Date;

  @ApiProperty({ description: 'MyFatoorah invoice ID' })
  @Prop({ type: String, trim: true, index: true })
  myfatoorah_invoice_id?: string;

  @ApiProperty({ description: 'MyFatoorah payment ID' })
  @Prop({ type: String, trim: true, index: true })
  myfatoorah_payment_id?: string;

  @ApiProperty({ description: 'PDF download URL' })
  @Prop({ type: String, trim: true })
  pdf_url?: string;

  @ApiProperty({ description: 'Payment method used' })
  @Prop({ type: String, trim: true })
  payment_method?: string;

  @ApiProperty({ description: 'Invoice line items' })
  @Prop({
    type: [
      {
        description: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        unit_price: { type: Number, required: true, min: 0 },
        total_price: { type: Number, required: true, min: 0 },
        period_start: { type: Date },
        period_end: { type: Date },
      },
    ],
    default: [],
    _id: false,
  })
  line_items!: Array<{
    description: string;
    quantity: number;
    unit_price: number;
    total_price: number;
    period_start?: Date;
    period_end?: Date;
  }>;

  @ApiProperty({ description: 'Invoice notes or comments' })
  @Prop({ type: String, trim: true })
  notes?: string;

  @ApiProperty({ description: 'Additional invoice metadata' })
  @Prop({ type: MongooseSchema.Types.Mixed })
  metadata?: Record<string, unknown>;

  @ApiProperty({ description: 'User who created this invoice' })
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  created_by!: string;

  @ApiProperty({ description: 'User who last updated this invoice' })
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  updated_by?: string;

  @ApiProperty({ description: 'Creation timestamp' })
  createdAt?: Date;

  @ApiProperty({ description: 'Last update timestamp' })
  updatedAt?: Date;
}

export const InvoiceSchema = SchemaFactory.createForClass(Invoice);

// Indexes for performance optimization
InvoiceSchema.index({ vendor_id: 1, status: 1 });
InvoiceSchema.index({ invoice_number: 1 }, { unique: true });
InvoiceSchema.index({ billing_period_start: 1, billing_period_end: 1 });
InvoiceSchema.index({ due_date: 1, status: 1 });
InvoiceSchema.index({ myfatoorah_invoice_id: 1 });
InvoiceSchema.index({ myfatoorah_payment_id: 1 });
InvoiceSchema.index({ createdAt: 1 });

// Pre-save middleware for business logic
InvoiceSchema.pre('save', function (next) {
  const invoice = this as InvoiceDocument;

  // Auto-generate invoice number if not provided
  if (invoice.isNew && !invoice.invoice_number) {
    const timestamp = Date.now().toString();
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    invoice.invoice_number = `INV-${timestamp}-${random}`;
  }

  // Calculate total amount
  if (invoice.isModified(['amount_subtotal', 'amount_tax', 'amount_discount'])) {
    invoice.amount_total = invoice.amount_subtotal + invoice.amount_tax - invoice.amount_discount;
  }

  // Update status based on payment
  if (invoice.isModified('amount_paid')) {
    if (invoice.amount_paid === 0) {
      invoice.status = invoice.status === 'draft' ? 'draft' : 'open';
    } else if (invoice.amount_paid >= invoice.amount_total) {
      invoice.status = 'paid';
      if (!invoice.paid_at) {
        invoice.paid_at = new Date();
      }
    }
  }

  // Handle refund status
  if (
    invoice.isModified('amount_refunded') &&
    invoice.amount_refunded &&
    invoice.amount_refunded > 0
  ) {
    if (invoice.amount_refunded >= invoice.amount_total) {
      invoice.status = 'refunded';
    } else {
      invoice.status = 'partially_refunded';
    }
  }

  next();
});

// Transform _id to id in JSON output
InvoiceSchema.set('toJSON', {
  transform: function (doc, ret) {
    (ret as any).id = ret._id;
    delete (ret as any)._id;
    delete (ret as any).__v;
    return ret;
  },
});

// Virtual for checking if invoice is overdue
InvoiceSchema.virtual('is_overdue').get(function () {
  const now = new Date();
  return this.status === 'open' && this.due_date < now;
});

// Virtual for remaining amount
InvoiceSchema.virtual('amount_remaining').get(function () {
  return Math.max(0, this.amount_total - this.amount_paid - (this.amount_refunded || 0));
});
