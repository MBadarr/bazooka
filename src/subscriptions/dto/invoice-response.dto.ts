import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InvoiceStatus } from '../enums/invoice-status.enum';

export class InvoiceLineItemResponseDto {
  @ApiProperty({ description: 'Description of the line item' })
  description!: string;

  @ApiProperty({ description: 'Quantity of the item' })
  quantity!: number;

  @ApiProperty({ description: 'Unit price of the item' })
  unit_price!: number;

  @ApiProperty({ description: 'Total price for this line item' })
  total_price!: number;

  @ApiPropertyOptional({ description: 'Period start date for this line item' })
  period_start?: Date;

  @ApiPropertyOptional({ description: 'Period end date for this line item' })
  period_end?: Date;
}

export class InvoiceResponseDto {
  @ApiProperty({ description: 'Invoice ID' })
  id!: string;

  @ApiProperty({ description: 'Unique invoice number' })
  invoice_number!: string;

  @ApiPropertyOptional({ description: 'Associated vendor subscription ID' })
  vendor_subscription_id?: string;

  @ApiProperty({ description: 'Vendor user ID' })
  vendor_id!: string;

  @ApiProperty({ description: 'Subscription plan ID' })
  plan_id!: string;

  @ApiProperty({ description: 'Subtotal amount before tax and discounts' })
  amount_subtotal!: number;

  @ApiProperty({ description: 'Tax amount' })
  amount_tax!: number;

  @ApiProperty({ description: 'Discount amount applied' })
  amount_discount!: number;

  @ApiProperty({ description: 'Total amount after tax and discounts' })
  amount_total!: number;

  @ApiProperty({ description: 'Amount actually paid' })
  amount_paid!: number;

  @ApiPropertyOptional({ description: 'Amount refunded' })
  amount_refunded?: number;

  @ApiProperty({ description: 'Currency code' })
  currency!: string;

  @ApiProperty({
    description: 'Invoice status',
    enum: InvoiceStatus,
  })
  status!: InvoiceStatus;

  @ApiProperty({ description: 'Billing period start date' })
  billing_period_start!: Date;

  @ApiProperty({ description: 'Billing period end date' })
  billing_period_end!: Date;

  @ApiProperty({ description: 'Invoice due date' })
  due_date!: Date;

  @ApiPropertyOptional({ description: 'Date when invoice was paid' })
  paid_at?: Date;

  @ApiPropertyOptional({ description: 'Date when invoice was voided' })
  voided_at?: Date;

  @ApiPropertyOptional({ description: 'MyFatoorah invoice ID' })
  myfatoorah_invoice_id?: string;

  @ApiPropertyOptional({ description: 'MyFatoorah payment ID' })
  myfatoorah_payment_id?: string;

  @ApiPropertyOptional({ description: 'PDF download URL' })
  pdf_url?: string;

  @ApiPropertyOptional({ description: 'Payment method used' })
  payment_method?: string;

  @ApiProperty({
    description: 'Invoice line items',
    type: [InvoiceLineItemResponseDto],
  })
  line_items!: InvoiceLineItemResponseDto[];

  @ApiPropertyOptional({ description: 'Invoice notes or comments' })
  notes?: string;

  @ApiPropertyOptional({ description: 'Additional invoice metadata' })
  metadata?: Record<string, unknown>;

  @ApiProperty({ description: 'User who created this invoice' })
  created_by!: string;

  @ApiPropertyOptional({ description: 'User who last updated this invoice' })
  updated_by?: string;

  @ApiProperty({ description: 'Creation timestamp' })
  createdAt!: Date;

  @ApiProperty({ description: 'Last update timestamp' })
  updatedAt!: Date;

  @ApiPropertyOptional({ description: 'Whether invoice is overdue' })
  is_overdue?: boolean;

  @ApiPropertyOptional({ description: 'Remaining amount to be paid' })
  amount_remaining?: number;
}

export class InvoiceListResponseDto {
  @ApiProperty({
    description: 'List of invoices',
    type: [InvoiceResponseDto],
  })
  invoices!: InvoiceResponseDto[];

  @ApiProperty({ description: 'Total number of invoices' })
  total!: number;

  @ApiProperty({ description: 'Current page number' })
  page!: number;

  @ApiProperty({ description: 'Total number of pages' })
  totalPages!: number;

  @ApiProperty({ description: 'Number of items per page' })
  limit!: number;
}

export class RefundResponseDto {
  @ApiProperty({ description: 'Updated invoice after refund' })
  invoice!: InvoiceResponseDto;

  @ApiProperty({ description: 'Refund amount processed' })
  refundAmount!: number;

  @ApiProperty({ description: 'Refund ID from payment gateway' })
  refundId!: string;

  @ApiProperty({ description: 'Refund status' })
  refundStatus!: string;
}
