import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class VendorAllocationDto {
  @ApiProperty({ description: 'Vendor ID' })
  @IsString()
  @IsNotEmpty()
  vendorId!: string;

  @ApiProperty({ description: 'Vendor name', example: 'Tech Store' })
  @IsString()
  @IsNotEmpty()
  vendorName!: string;

  @ApiProperty({ description: 'MyFatoorah supplier code', example: 'SUP-12345' })
  @IsString()
  @IsNotEmpty()
  supplierCode!: string;

  @ApiProperty({ description: 'Amount allocated to vendor in cents', example: 50000 })
  @IsNumber()
  @Min(1)
  amountCents!: number;

  @ApiPropertyOptional({ description: 'Percentage of total payment', example: 50.0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  percentage?: number;

  @ApiPropertyOptional({ description: 'Additional metadata', type: Object })
  @IsOptional()
  metadata?: Record<string, any>;
}

export class CustomerPaymentInfoDto {
  @ApiPropertyOptional({ description: 'Customer name', example: 'John Doe' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ description: 'Customer email', example: 'customer@example.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ description: 'Customer mobile', example: '+96512345678' })
  @IsOptional()
  @IsString()
  mobile?: string;

  @ApiPropertyOptional({ description: 'Billing address ID' })
  @IsOptional()
  @IsString()
  billingAddressId?: string;
}

export class CreatePaymentDto {
  @ApiProperty({ description: 'Order ID' })
  @IsString()
  @IsNotEmpty()
  orderId!: string;

  @ApiProperty({ description: 'Customer ID' })
  @IsString()
  @IsNotEmpty()
  customerId!: string;

  @ApiProperty({ description: 'Payment amount in cents', example: 99900 })
  @IsNumber()
  @Min(1)
  amountCents!: number;

  @ApiPropertyOptional({ description: 'Currency', example: 'KWD', default: 'KWD' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ description: 'Tax amount in cents', example: 5000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  taxAmountCents?: number;

  @ApiPropertyOptional({ description: 'Shipping amount in cents', example: 500 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  shippingAmountCents?: number;

  @ApiPropertyOptional({ description: 'Discount amount in cents', example: 1000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discountAmountCents?: number;

  @ApiPropertyOptional({ description: 'MyFatoorah payment method ID' })
  @IsOptional()
  @IsNumber()
  paymentMethodId?: number;

  @ApiPropertyOptional({ description: 'Enable multi-vendor payment', default: false })
  @IsOptional()
  @IsBoolean()
  isMultiVendor?: boolean;

  @ApiPropertyOptional({
    description: 'Vendor allocations for multi-vendor payments',
    type: [VendorAllocationDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VendorAllocationDto)
  suppliers?: VendorAllocationDto[];

  @ApiPropertyOptional({ description: 'Inventory reservation ID' })
  @IsOptional()
  @IsString()
  reservationId?: string;

  @ApiPropertyOptional({
    description: 'Customer payment information',
    type: CustomerPaymentInfoDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => CustomerPaymentInfoDto)
  customerInfo?: CustomerPaymentInfoDto;

  @ApiPropertyOptional({ description: 'Success callback URL' })
  @IsOptional()
  @IsString()
  callbackUrl?: string;

  @ApiPropertyOptional({ description: 'Error callback URL' })
  @IsOptional()
  @IsString()
  errorUrl?: string;

  @ApiPropertyOptional({ description: 'Additional metadata', type: Object })
  @IsOptional()
  metadata?: Record<string, any>;
}
