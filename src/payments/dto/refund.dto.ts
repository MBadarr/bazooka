import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import {
  IsNumber,
  IsOptional,
  IsString,
  Min,
  IsArray,
  ValidateNested,
  IsEnum,
  IsNotEmpty,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum RefundType {
  FULL = 'full',
  PARTIAL = 'partial',
  ITEM_LEVEL = 'item_level',
}

export enum RefundReason {
  CUSTOMER_REQUEST = 'customer_request',
  DEFECTIVE_PRODUCT = 'defective_product',
  WRONG_ITEM = 'wrong_item',
  NOT_AS_DESCRIBED = 'not_as_described',
  DAMAGED_IN_SHIPPING = 'damaged_in_shipping',
  ORDER_CANCELLED = 'order_cancelled',
  DUPLICATE_PAYMENT = 'duplicate_payment',
  FRAUD_PREVENTION = 'fraud_prevention',
  ADMIN_DECISION = 'admin_decision',
  OTHER = 'other',
}

export class RefundItemDto {
  @ApiProperty({ description: 'Order item ID or product ID' })
  @IsString()
  @IsNotEmpty()
  itemId!: string;

  @ApiProperty({ description: 'Quantity to refund' })
  @IsNumber()
  @Min(1)
  quantity!: number;

  @ApiProperty({ description: 'Refund amount in cents for this item' })
  @IsNumber()
  @Min(1)
  refundAmountCents!: number;

  @ApiPropertyOptional({ description: 'Reason for refunding this item', enum: RefundReason })
  @IsOptional()
  @IsEnum(RefundReason)
  reason?: RefundReason;

  @ApiPropertyOptional({ description: 'Additional notes for this item' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Whether to restore inventory for this item', default: true })
  @IsOptional()
  restoreInventory?: boolean;
}

export class CreateRefundDto {
  @ApiProperty({ description: 'Payment ID to refund' })
  @IsString()
  @IsNotEmpty()
  paymentId!: string;

  @ApiProperty({ description: 'Order ID associated with the payment' })
  @IsString()
  @IsNotEmpty()
  orderId!: string;

  @ApiProperty({ description: 'Refund type', enum: RefundType })
  @IsEnum(RefundType)
  refundType!: RefundType;

  @ApiPropertyOptional({ description: 'Total refund amount in cents (for full/partial refunds)' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  refundAmountCents?: number;

  @ApiPropertyOptional({
    description: 'Items to refund (for item-level refunds)',
    type: [RefundItemDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RefundItemDto)
  items?: RefundItemDto[];

  @ApiProperty({ description: 'Reason for refund', enum: RefundReason })
  @IsEnum(RefundReason)
  reason!: RefundReason;

  @ApiPropertyOptional({ description: 'Additional refund notes' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'User ID who initiated the refund' })
  @IsOptional()
  @IsString()
  initiatedBy?: string;

  @ApiPropertyOptional({ description: 'Whether to restore inventory', default: true })
  @IsOptional()
  restoreInventory?: boolean;

  @ApiPropertyOptional({ description: 'Whether to notify customer', default: true })
  @IsOptional()
  notifyCustomer?: boolean;

  @ApiPropertyOptional({ description: 'Additional metadata', type: Object })
  @IsOptional()
  metadata?: Record<string, any>;
}

export class MakeRefundDto {
  @ApiPropertyOptional({ description: 'PaymentId to refund (or provide invoiceId instead)' })
  @IsOptional()
  @IsString()
  paymentId?: string;

  @ApiPropertyOptional({ description: 'InvoiceId to refund (or provide paymentId instead)' })
  @IsOptional()
  @IsString()
  invoiceId?: string;

  @ApiPropertyOptional({ description: 'Amount to refund in cents (omit for full refund)' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  amountCents?: number;

  @ApiPropertyOptional({ description: 'Refund comment or reason' })
  @IsOptional()
  @IsString()
  comment?: string;

  @ApiPropertyOptional({ description: 'Refund reason', enum: RefundReason })
  @IsOptional()
  @IsEnum(RefundReason)
  reason?: RefundReason;

  @ApiPropertyOptional({ description: 'User ID who initiated the refund' })
  @IsOptional()
  @IsString()
  initiatedBy?: string;

  @ApiPropertyOptional({ description: 'Additional metadata', type: Object })
  @IsOptional()
  metadata?: Record<string, any>;
}

export class RefundStatusQueryDto {
  @ApiPropertyOptional({ description: 'Refund reference ID' })
  @IsOptional()
  @IsString()
  refundReference?: string;

  @ApiPropertyOptional({ description: 'MyFatoorah invoice ID' })
  @IsOptional()
  @IsString()
  invoiceId?: string;

  @ApiPropertyOptional({ description: 'MyFatoorah payment ID' })
  @IsOptional()
  @IsString()
  paymentId?: string;

  @ApiPropertyOptional({ description: 'Order ID' })
  @IsOptional()
  @IsString()
  orderId?: string;

  @ApiPropertyOptional({ description: 'Customer ID' })
  @IsOptional()
  @IsString()
  customerId?: string;
}

export class RefundHistoryFiltersDto {
  @ApiPropertyOptional({ description: 'Customer ID to filter by' })
  @IsOptional()
  @IsString()
  customerId?: string;

  @ApiPropertyOptional({ description: 'Order ID to filter by' })
  @IsOptional()
  @IsString()
  orderId?: string;

  @ApiPropertyOptional({ description: 'Payment ID to filter by' })
  @IsOptional()
  @IsString()
  paymentId?: string;

  @ApiPropertyOptional({ description: 'Refund type to filter by', enum: RefundType })
  @IsOptional()
  @IsEnum(RefundType)
  refundType?: RefundType;

  @ApiPropertyOptional({ description: 'Refund reason to filter by', enum: RefundReason })
  @IsOptional()
  @IsEnum(RefundReason)
  reason?: RefundReason;

  @ApiPropertyOptional({ description: 'Start date (ISO string)', example: '2024-01-01T00:00:00Z' })
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional({ description: 'End date (ISO string)', example: '2024-12-31T23:59:59Z' })
  @IsOptional()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Minimum refund amount in cents' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minAmountCents?: number;

  @ApiPropertyOptional({ description: 'Maximum refund amount in cents' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  maxAmountCents?: number;

  @ApiPropertyOptional({ description: 'Page number', example: 1, default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ description: 'Items per page', example: 20, default: 20 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  limit?: number;
}
