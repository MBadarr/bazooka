import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  Max,
} from 'class-validator';
import { PopularitySort } from '../enums/filter.enums';
import { IsValidPriceRange, IsValidDiscountRange } from '../decorators/range-validation.decorator';
import { IsValidSearchTerm } from '../decorators/search-validation.decorator';
import { ProductStatus } from '../schemas/product.schema';

export class FilterProductsDto {
  @ApiPropertyOptional({ description: 'Vendor ID to filter by' })
  @IsOptional()
  @IsMongoId()
  vendorId?: string;

  @ApiPropertyOptional({
    description:
      'Minimum price filter - applies to discount price for products on sale, original price otherwise',
    minimum: 0,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @IsValidPriceRange()
  @Type(() => Number)
  minPrice?: number;

  @ApiPropertyOptional({
    description:
      'Maximum price filter - applies to discount price for products on sale, original price otherwise',
    minimum: 0,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @IsValidPriceRange()
  @Type(() => Number)
  maxPrice?: number;

  @ApiPropertyOptional({
    description: 'Minimum discount percentage',
    minimum: 0,
    maximum: 100,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  @IsValidDiscountRange()
  @Type(() => Number)
  minDiscount?: number;

  @ApiPropertyOptional({
    description: 'Maximum discount percentage',
    minimum: 0,
    maximum: 100,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  @IsValidDiscountRange()
  @Type(() => Number)
  maxDiscount?: number;

  @ApiPropertyOptional({
    enum: PopularitySort,
    description: 'Sort by popularity: EARLIEST (oldest first) or LATEST (newest first)',
    example: PopularitySort.LATEST,
  })
  @IsOptional()
  @IsEnum(PopularitySort)
  popularity?: PopularitySort;

  @ApiPropertyOptional({
    description: 'Category ID to filter by',
  })
  @IsOptional()
  @IsMongoId()
  categoryId?: string;

  @ApiPropertyOptional({
    description:
      'Array of subcategory IDs to filter by (can be a single ID or comma-separated IDs)',
    type: [String],
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value === 'string') {
      return value
        .split(',')
        .map((id) => id.trim())
        .filter((id) => id.length > 0);
    }
    return Array.isArray(value) ? value : [];
  })
  @IsArray()
  @IsMongoId({ each: true })
  subCategoryIds?: string[];

  @ApiPropertyOptional({
    description: 'Filter products with rating greater than or equal to specified value (0-5)',
    minimum: 0,
    maximum: 5,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  @Type(() => Number)
  rating?: number;

  @ApiPropertyOptional({
    description:
      'Search term across multiple product fields: title, arabicTitle, description, arabicDescription, slug, tags, variants, productMeasurementUnit, currency',
  })
  @IsOptional()
  @IsString()
  @IsValidSearchTerm()
  search?: string;

  @ApiPropertyOptional({
    description: 'Page number for pagination (default: 1)',
    minimum: 1,
    default: 1,
    example: 1,
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @ApiPropertyOptional({
    description: 'Number of items per page (default: 10)',
    minimum: 1,
    maximum: 100,
    default: 10,
    example: 20,
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  perpage?: number;

  @ApiPropertyOptional({
    description:
      'Promotion ID to filter by - validates vendorId matches between products and promotions',
  })
  @IsOptional()
  @IsMongoId()
  promotionId?: string;

  @ApiPropertyOptional({
    description:
      'Filter by featured status: null (show all), true (featured only), false (non-featured only)',
    type: 'boolean',
    example: null,
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'null' || value === null || value === undefined) return null;
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return null;
  })
  isFeatured?: boolean | null;

  @ApiPropertyOptional({
    enum: ProductStatus,
    description:
      'Filter by product status: null (show all - default), active (active only), pending (pending only), rejected (rejected only), inactive (inactive only)',
    example: null,
  })
  @IsOptional()
  @IsEnum(ProductStatus)
  productStatus?: ProductStatus;

  @ApiPropertyOptional({
    description:
      'Filter by redeem purchase availability: null (show all), true (available on redeem purchase only), false (not available on redeem purchase only)',
    type: 'boolean',
    example: null,
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'null' || value === null || value === undefined) return null;
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return null;
  })
  isProductAvailableOnRedeemPurchase?: boolean | null;
}
