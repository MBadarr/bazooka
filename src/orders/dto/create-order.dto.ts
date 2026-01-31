import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
  IsEnum,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentMethod } from '../schemas/order.schema';

export class ProductVariantDto {
  @ApiProperty({ description: 'Variant name', example: 'Color' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiProperty({ description: 'Variant value', example: 'Red' })
  @IsString()
  @IsOptional()
  value?: string;

  @ApiPropertyOptional({ description: 'Display value', example: 'Crimson Red' })
  @IsOptional()
  displayValue?: string;
}

export class TaxBreakdownDto {
  @ApiProperty({ description: 'Tax type', example: 'VAT' })
  @IsString()
  @IsOptional()
  taxType!: string;

  @ApiProperty({ description: 'Tax rate percentage', example: 18.5 })
  @IsNumber()
  @Min(0)
  @IsOptional()
  rate!: number;

  @ApiProperty({ description: 'Tax amount in cents', example: 185 })
  @IsNumber()
  @Min(0)
  @IsOptional()
  taxAmountCents!: number;

  @ApiPropertyOptional({ description: 'Tax jurisdiction', example: 'KW' })
  @IsOptional()
  @IsString()
  jurisdiction?: string;
}

export class OrderItemDto {
  @ApiProperty({ description: 'Vendor ID' })
  @IsString()
  @IsNotEmpty()
  vendorId!: string;

  @ApiProperty({ description: 'User ID' })
  @IsString()
  @IsNotEmpty()
  userId!: string;

  @ApiPropertyOptional({ description: 'Product ID' })
  @IsOptional()
  @IsString()
  productId?: string;

  @ApiProperty({ description: 'Product title', example: 'iPhone 15 Pro' })
  @IsString()
  @IsOptional()
  title?: string;

  @ApiPropertyOptional({ description: 'Product description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Product SKU', example: 'IPH15P-256-BLK' })
  @IsOptional()
  @IsString()
  sku?: string;

  @ApiPropertyOptional({ description: 'Product barcode' })
  @IsOptional()
  @IsString()
  barcode?: string;

  @ApiProperty({ description: 'Category ID' })
  @IsString()
  @IsNotEmpty()
  categoryId!: string;

  @ApiPropertyOptional({ description: 'Subcategory ID' })
  @IsOptional()
  @IsString()
  subcategoryId?: string;

  @ApiPropertyOptional({ description: 'Product variants', type: [ProductVariantDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductVariantDto)
  variants?: ProductVariantDto[];

  @ApiProperty({ description: 'Unit price in cents', example: 99900 })
  @IsNumber()
  @Min(1)
  unitPriceCents!: number;

  @ApiPropertyOptional({
    description:
      'Unit price amount in KWD (preferred). If provided, it will be used instead of cents.',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  unitPriceAmount?: number;

  @ApiProperty({ description: 'Quantity', example: 2 })
  @IsNumber()
  @Min(1)
  quantity!: number;

  @ApiProperty({ description: 'Line total in cents (unitPrice * quantity)', example: 199800 })
  @IsNumber()
  @IsOptional()
  @Min(0)
  lineTotalCents?: number;

  @ApiPropertyOptional({ description: 'Line total amount in KWD' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  lineTotalAmount?: number;

  @ApiPropertyOptional({ description: 'Discount amount in cents', example: 5000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discountCents?: number;

  @ApiPropertyOptional({ description: 'Discount amount in KWD' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discountAmount?: number;

  @ApiPropertyOptional({ description: 'Final price in cents after discounts', example: 194800 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  finalPriceCents?: number;

  @ApiPropertyOptional({ description: 'Final price amount in KWD after discounts' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  finalPriceAmount?: number;

  @ApiPropertyOptional({ description: 'Tax breakdown', type: [TaxBreakdownDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TaxBreakdownDto)
  taxes?: TaxBreakdownDto[];

  @ApiPropertyOptional({ description: 'Total tax amount in cents', example: 3500 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  totalTaxCents?: number;

  @ApiPropertyOptional({ description: 'Total tax amount in KWD' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  totalTaxAmount?: number;

  @ApiPropertyOptional({ description: 'Applied promotion ID' })
  @IsOptional()
  @IsString()
  appliedPromotionId?: string;

  @ApiPropertyOptional({ description: 'Promotion discounted price in cents', example: 1000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  promotionDiscountedPrice?: number;

  @ApiPropertyOptional({ description: 'Applied coupon ID' })
  @IsOptional()
  @IsString()
  appliedCouponId?: string;

  @ApiPropertyOptional({ description: 'Coupon discounted price in cents', example: 500 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  couponDiscountedPrice?: number;

  @ApiPropertyOptional({ description: 'Coupon code' })
  @IsOptional()
  @IsString()
  couponCode?: string;

  @ApiPropertyOptional({
    description: 'Loyalty points available on this item',
    example: 'True or False',
  })
  @IsOptional()
  @IsBoolean()
  isLoyaltyPointsAvailable?: boolean;

  @ApiPropertyOptional({ description: 'Applied loyalty points', example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  appliedLoyaltyPoints?: number;

  @ApiPropertyOptional({ description: 'Applied gift card amount in cents', example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  appliedGiftLoyaltyPointsAmount?: number;

  @ApiPropertyOptional({ description: 'Is product returnable', default: true })
  @IsOptional()
  @IsBoolean()
  isReturnable?: boolean;

  @ApiPropertyOptional({ description: 'Return window expiration date' })
  @IsOptional()
  @Type(() => Date)
  returnWindowExpiresAt?: Date;

  @ApiPropertyOptional({ description: 'Product weight in grams', example: 200 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  weightGrams?: number;

  @ApiPropertyOptional({ description: 'Product dimensions' })
  @IsOptional()
  dimensions?: {
    length?: number;
    width?: number;
    height?: number;
    unit?: string;
  };

  @ApiPropertyOptional({ description: 'Product image URLs', type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  imageUrls?: string[];

  @ApiPropertyOptional({ description: 'Additional metadata', type: Object })
  @IsOptional()
  metadata?: Record<string, any>;
}

export class BillingAddressDto {
  @ApiProperty({ description: 'Full name', example: 'John Doe' })
  @IsString()
  @IsNotEmpty()
  fullName!: string;

  @ApiProperty({ description: 'Address line 1', example: '123 Main St' })
  @IsString()
  @IsNotEmpty()
  addressLine1!: string;

  @ApiPropertyOptional({ description: 'Address line 2', example: 'Apt 4B' })
  @IsOptional()
  @IsString()
  addressLine2?: string;

  @ApiProperty({ description: 'City', example: 'Kuwait City' })
  @IsString()
  @IsNotEmpty()
  city!: string;

  @ApiProperty({ description: 'State/Province', example: 'Al Asimah' })
  @IsString()
  @IsNotEmpty()
  state!: string;

  @ApiProperty({ description: 'Postal code', example: '12345' })
  @IsString()
  @IsNotEmpty()
  postalCode!: string;

  @ApiProperty({ description: 'Country', example: 'Kuwait' })
  @IsString()
  @IsNotEmpty()
  country!: string;

  @ApiPropertyOptional({ description: 'Tax ID/VAT number' })
  @IsOptional()
  @IsString()
  taxId?: string;
}

export class OrderTotalsDto {
  @ApiProperty({ description: 'Subtotal in cents (sum of all line totals)', example: 199800 })
  @IsNumber()
  @Min(0)
  subtotalCents!: number;

  @ApiPropertyOptional({ description: 'Subtotal amount in KWD' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  subtotalAmount?: number;

  @ApiPropertyOptional({ description: 'Total discount in cents', example: 5000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  totalDiscountCents?: number;

  @ApiPropertyOptional({ description: 'Total discount amount in KWD' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  totalDiscountAmount?: number;

  @ApiPropertyOptional({ description: 'Total tax in cents', example: 3500 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  totalTaxCents?: number;

  @ApiPropertyOptional({ description: 'Shipping cost in cents', example: 500 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  shippingCents?: number;

  @ApiPropertyOptional({ description: 'Shipping cost amount in KWD' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  shippingAmount?: number;

  @ApiPropertyOptional({ description: 'Handling fees in cents', example: 200 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  handlingCents?: number;

  @ApiPropertyOptional({ description: 'Handling fees amount in KWD' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  handlingAmount?: number;

  @ApiPropertyOptional({ description: 'Total payable amount in cents', example: 198800 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  totalPayableCents?: number;

  @ApiPropertyOptional({ description: 'Total payable amount in KWD' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  totalPayableAmount?: number;

  @ApiPropertyOptional({ description: 'Exchange rate', example: 1.0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  exchangeRate?: number;

  @ApiPropertyOptional({ description: 'Base currency', example: 'USD' })
  @IsOptional()
  @IsString()
  baseCurrency?: string;
}

export class CreateOrderDto {
  @ApiProperty({ description: 'User ID (customer)' })
  @IsString()
  @IsNotEmpty()
  userId!: string;

  @ApiProperty({ description: 'Vendor ID (seller)' })
  @IsString()
  @IsNotEmpty()
  vendorId!: string;

  @ApiPropertyOptional({ description: 'Order transaction ID', example: '123456' })
  @IsOptional()
  @IsString()
  transactionId?: string;

  @ApiProperty({ description: 'Order items', type: [OrderItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items!: OrderItemDto[];

  @ApiPropertyOptional({ description: 'Order currency', example: 'KWD', default: 'KWD' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiProperty({ description: 'Order totals', type: OrderTotalsDto })
  @ValidateNested()
  @Type(() => OrderTotalsDto)
  totals!: OrderTotalsDto;

  @ApiPropertyOptional({ description: 'Billing address ID' })
  @IsString()
  @IsOptional()
  billingAddressId?: string;

  @ApiPropertyOptional({ description: 'Billing address snapshot', type: BillingAddressDto })
  @ValidateNested()
  @IsOptional()
  @Type(() => BillingAddressDto)
  billingAddress?: BillingAddressDto;

  @ApiPropertyOptional({ description: 'User shipping address ID' })
  @IsOptional()
  @IsString()
  userAddressId?: string;

  @ApiPropertyOptional({ description: 'Customer notes' })
  @IsOptional()
  @IsString()
  customerNotes?: string;

  @ApiPropertyOptional({ description: 'Additional metadata', type: Object })
  @IsOptional()
  metadata?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Payment method', enum: PaymentMethod })
  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  @ApiPropertyOptional({ description: 'Coupon code applied at order level' })
  @IsOptional()
  @IsString()
  couponCode?: string;

  @ApiPropertyOptional({
    description: 'Applied loyalty points for discount calculation',
    example: 150,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  appliedLoyaltyPoints?: number;

  @ApiPropertyOptional({ description: 'Available loyalty points for user', example: 595 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  availableLoyaltyPoints?: number;

  @ApiPropertyOptional({ description: 'Points discount amount in KWD', example: 3 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  pointsDiscountAmount?: number;
}
