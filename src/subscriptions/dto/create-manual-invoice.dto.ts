import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsMongoId,
  IsDateString,
  IsOptional,
  IsArray,
  ValidateNested,
  IsString,
  IsNumber,
  Min,
  IsObject,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';

export class InvoiceLineItemDto {
  @ApiProperty({ description: 'Description of the line item' })
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => value?.trim())
  description!: string;

  @ApiProperty({ description: 'Quantity of the item' })
  @IsNumber()
  @Min(1)
  quantity!: number;

  @ApiProperty({ description: 'Unit price of the item' })
  @IsNumber()
  @Min(0)
  unitPrice!: number;

  @ApiProperty({ description: 'Total price for this line item' })
  @IsNumber()
  @Min(0)
  totalPrice!: number;

  @ApiPropertyOptional({ description: 'Period start date for this line item' })
  @IsOptional()
  @IsDateString()
  periodStart?: string;

  @ApiPropertyOptional({ description: 'Period end date for this line item' })
  @IsOptional()
  @IsDateString()
  periodEnd?: string;
}

export class CreateManualInvoiceDto {
  @ApiPropertyOptional({ description: 'Vendor subscription ID (optional for manual invoices)' })
  @IsOptional()
  @IsMongoId()
  vendorSubscriptionId?: string;

  @ApiProperty({ description: 'Vendor ID' })
  @IsNotEmpty()
  @IsMongoId()
  vendorId!: string;

  @ApiProperty({ description: 'Subscription plan ID' })
  @IsNotEmpty()
  @IsMongoId()
  planId!: string;

  @ApiProperty({ description: 'Billing period start date' })
  @IsNotEmpty()
  @IsDateString()
  billingPeriodStart!: string;

  @ApiProperty({ description: 'Billing period end date' })
  @IsNotEmpty()
  @IsDateString()
  billingPeriodEnd!: string;

  @ApiPropertyOptional({ description: 'Invoice due date (defaults to 7 days from creation)' })
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiPropertyOptional({
    description: 'Invoice line items (if not provided, will use plan pricing)',
    type: [InvoiceLineItemDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineItemDto)
  lineItems?: InvoiceLineItemDto[];

  @ApiPropertyOptional({ description: 'Additional notes for the invoice' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim())
  notes?: string;

  @ApiPropertyOptional({ description: 'Additional metadata for the invoice' })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
