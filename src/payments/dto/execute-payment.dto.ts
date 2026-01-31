import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
  MaxLength,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';

class SupplierSplitDto {
  @ApiProperty({ description: 'MyFatoorah Supplier Code', example: 'SUP-12345' })
  @IsString()
  supplierCode!: string;

  @ApiPropertyOptional({ description: 'Optional internal vendor id (ObjectId) for mapping' })
  @IsOptional()
  @IsString()
  vendorId?: string;

  @ApiPropertyOptional({ description: 'Optional vendor display name' })
  @IsOptional()
  @IsString()
  vendorName?: string;

  @ApiPropertyOptional({
    description: 'Absolute amount to allocate to this supplier (in invoice currency)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  amount?: number;

  @ApiPropertyOptional({
    description:
      'Percentage share (0-100). If amounts not provided, backend will compute based on percentage.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  percentage?: number;

  @ApiPropertyOptional({ description: 'Any extra metadata for this supplier', type: Object })
  @IsOptional()
  meta?: Record<string, any>;
}

export class ExecutePaymentDto {
  @ApiProperty({ description: 'Total amount to charge', example: 12.5 })
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? value : Number(value)
  )
  @Type(() => Number)
  @IsNumber()
  amount!: number;

  @ApiPropertyOptional({ example: 'KWD' })
  @IsOptional()
  @IsString()
  currency?: string = 'KWD';

  @ApiPropertyOptional({ description: 'MyFatoorah PaymentMethodId (1 for default payment method)' })
  @IsOptional()
  @Type(() => Number)
  paymentMethodId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  customerEmail?: string;

  @ApiPropertyOptional({ description: 'Customer mobile number (max 15 characters)', example: '+965123456789' })
  @IsOptional()
  @IsString()
  @MaxLength(15)
  customerMobile?: string;

  @ApiPropertyOptional({ description: 'Internal Order ID' })
  @IsOptional()
  @IsString()
  orderId?: string;

  @ApiPropertyOptional({ description: 'Internal Customer/User ID (defaults to auth user)' })
  @IsOptional()
  @IsString()
  customerId?: string;

  @ApiPropertyOptional({ description: 'Custom metadata to store with payment' })
  @IsOptional()
  metadata?: Record<string, any>;

  @ApiPropertyOptional({
    description: 'Enable multiple vendors (suppliers) for this payment',
    default: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  enableMultipleVendors?: boolean;

  @ApiPropertyOptional({
    description: 'Supplier allocations for multi-vendor payments',
    type: [SupplierSplitDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SupplierSplitDto)
  suppliers?: SupplierSplitDto[];

  // Optional fields aligned with MyFatoorah ExecutePayment
  @ApiPropertyOptional({ description: 'Language for hosted page (en|ar)', example: 'en' })
  @IsOptional()
  @IsString()
  language?: string;

  @ApiPropertyOptional({ description: 'Country code for customer mobile', example: '+965' })
  @IsOptional()
  @IsString()
  mobileCountryCode?: string;

  @ApiPropertyOptional({ description: 'Customer civil id' })
  @IsOptional()
  customerCivilId?: number | string;

  @ApiPropertyOptional({ description: 'User defined field forwarded to gateway' })
  @IsOptional()
  @IsString()
  userDefinedField?: string;

  @ApiPropertyOptional({ description: 'Invoice expiry date (ISO8601 or MyFatoorah format)' })
  @IsOptional()
  @IsString()
  expiryDate?: string;

  @ApiPropertyOptional({
    description: 'Customer address to include on invoice',
    type: Object,
    example: {
      Block: '',
      Street: '',
      HouseBuildingNo: '',
      Address: '',
      AddressInstructions: '',
    },
  })
  @IsOptional()
  customerAddress?: {
    Block?: string;
    Street?: string;
    HouseBuildingNo?: string;
    Address?: string;
    AddressInstructions?: string;
  };

  @ApiPropertyOptional({
    description: 'Invoice item lines (optional; omit for single payment without items)',
    type: Array,
    example: [{ ItemName: 'Product 01', Quantity: 1, UnitPrice: 10.5, Description: 'desc' }],
  })
  @IsOptional()
  @IsArray()
  invoiceItems?: Array<{
    ItemName: string;
    Quantity: number;
    UnitPrice: number;
    Description?: string;
  }>;
}
