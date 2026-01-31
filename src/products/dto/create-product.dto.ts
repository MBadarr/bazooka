import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { Currency, ProductMeasurementUnit, ProductStatus } from '../schemas/product.schema';
import { ConditionalFieldValidation } from '../decorators/conditional-field-validation.decorator';

export class CreateProductDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  arabicTitle?: string;

  @ApiPropertyOptional({ description: 'Slug, unique. If omitted, backend may generate.' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  slug?: string;

  @ApiProperty({ description: 'Vendor ObjectId' })
  @IsMongoId()
  vendorId!: string;

  // userId is taken from the authenticated token; not accepted in payload

  @ApiProperty({ description: 'Category ObjectId' })
  @IsMongoId()
  categoryId!: string;

  @ApiProperty()
  @IsString()
  imageUrl!: string;

  @ApiPropertyOptional({ type: [String], description: 'Array of additional product image URLs' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  productImagesUrls?: string[];

  @ApiPropertyOptional({ description: 'SubCategory ObjectId' })
  @IsOptional()
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsMongoId()
  subCategoryId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  arabicDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  admin_comments?: string;

  @ApiProperty({ minimum: 0 })
  @IsNumber()
  @Min(0)
  productQuantity!: number;

  @ApiProperty({ enum: ProductMeasurementUnit })
  @IsEnum(ProductMeasurementUnit)
  productMeasurementUnit!: ProductMeasurementUnit;

  @ApiProperty({ minimum: 0 })
  @IsNumber()
  @Min(0)
  productPrice!: number;

  @ApiProperty({ enum: Currency })
  @IsEnum(Currency)
  currency!: Currency;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isEnabledtotalStock?: boolean;

  @ApiPropertyOptional({ minimum: 0 })
  @ConditionalFieldValidation('isEnabledtotalStock', true)
  @IsOptional()
  @IsNumber()
  @Min(0)
  totalStock?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @ConditionalFieldValidation('isEnabledtotalStock', true)
  @IsOptional()
  @IsNumber()
  @Min(0)
  lowStockThreshold?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  onSale?: boolean;

  @ApiPropertyOptional({ description: 'Promotion ObjectId' })
  @IsOptional()
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsMongoId()
  promotionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  orderPurchaseRedeemGiftPoint?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isProductAvailableOnRedeemPurchase?: boolean;

  @ApiPropertyOptional()
  @ConditionalFieldValidation('isProductAvailableOnRedeemPurchase', true)
  @IsOptional()
  @IsNumber()
  productPricingRedeemPoint?: number;

  @ApiPropertyOptional()
  @ConditionalFieldValidation('isProductAvailableOnRedeemPurchase', true)
  @IsOptional()
  @IsNumber()
  earnedRedeemPoints?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  tags?: string[];

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, string>;

  @ApiPropertyOptional({ type: Array })
  @IsOptional()
  @IsArray()
  variants?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  outOfStock?: boolean;

  @ApiPropertyOptional({ enum: ProductStatus })
  @IsOptional()
  @IsEnum(ProductStatus)
  productStatus?: ProductStatus;
}
