import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsEnum,
  IsNumber,
  IsDateString,
  IsBoolean,
  IsMongoId,
  Min,
  Max,
  MaxLength,
  ValidateIf,
  IsArray,
  IsObject,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CouponType, RecurringType, UserTier } from '../schemas/coupon.schema';

export class BOGOConfigDto {
  @ApiProperty({ description: 'Quantity to buy', minimum: 1 })
  @IsNumber()
  @Min(1)
  buyQuantity!: number;

  @ApiProperty({ description: 'Quantity to get free', minimum: 1 })
  @IsNumber()
  @Min(1)
  getQuantity!: number;

  @ApiPropertyOptional({ description: 'Applicable product IDs', type: [String] })
  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  applicableProducts?: string[];
}

export class TieredDiscountDto {
  @ApiProperty({ description: 'Minimum amount for this tier', minimum: 0 })
  @IsNumber()
  @Min(0)
  minAmount!: number;

  @ApiProperty({ description: 'Discount for this tier', minimum: 0 })
  @IsNumber()
  @Min(0)
  discount!: number;

  @ApiProperty({ description: 'Discount type', enum: ['percentage', 'fixed'] })
  @IsEnum(['percentage', 'fixed'])
  discountType!: 'percentage' | 'fixed';
}

export class CategoryDiscountDto {
  @ApiProperty({ description: 'Category ID' })
  @IsMongoId()
  categoryId!: string;

  @ApiProperty({ description: 'Discount for this category', minimum: 0 })
  @IsNumber()
  @Min(0)
  discount!: number;

  @ApiProperty({ description: 'Discount type', enum: ['percentage', 'fixed'] })
  @IsEnum(['percentage', 'fixed'])
  discountType!: 'percentage' | 'fixed';
}

export class CreateCouponDto {
  @ApiProperty({ description: 'Unique coupon code', maxLength: 50 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code!: string;

  @ApiPropertyOptional({ description: 'Coupon description', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({
    description: 'Type of coupon',
    enum: CouponType,
    example: CouponType.PERCENTAGE_DISCOUNT,
  })
  @IsEnum(CouponType)
  @IsNotEmpty()
  type!: CouponType;

  @ApiPropertyOptional({
    description: 'Discount (percentage or fixed amount)',
    minimum: 0,
    example: 10,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @ValidateIf((o) => o.type === CouponType.PERCENTAGE_DISCOUNT)
  @Max(100, { message: 'Percentage discount cannot exceed 100%' })
  discount?: number;

  @ApiPropertyOptional({ description: 'Applicable product IDs', type: [String] })
  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  applicableProducts?: string[];

  @ApiPropertyOptional({ description: 'Applicable vendor IDs', type: [String] })
  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  applicableVendors?: string[];

  @ApiPropertyOptional({ description: 'Applicable user IDs', type: [String] })
  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  applicableUsers?: string[];

  @ApiPropertyOptional({
    description: 'Minimum order value required to use coupon',
    minimum: 0,
    default: 0,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minOrderValue?: number;

  @ApiPropertyOptional({
    description: 'Maximum usage count globally',
    minimum: 1,
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  maxUsage?: number;

  @ApiPropertyOptional({
    description: 'Usage limit per user',
    minimum: 1,
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  perUserLimit?: number;

  @ApiProperty({
    description: 'Coupon valid from date',
    example: '2024-01-01T00:00:00.000Z',
  })
  @IsDateString()
  @IsNotEmpty()
  validFrom!: string;

  @ApiProperty({
    description: 'Coupon valid to date',
    example: '2024-12-31T23:59:59.000Z',
  })
  @IsDateString()
  @IsNotEmpty()
  validTo!: string;

  @ApiPropertyOptional({
    description: 'Whether coupon is active',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    description: 'BOGO configuration (required for BOGO type)',
    type: BOGOConfigDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => BOGOConfigDto)
  bogoConfig?: BOGOConfigDto;

  @ApiPropertyOptional({
    description: 'Free shipping threshold',
    minimum: 0,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  freeShippingThreshold?: number;

  // === CATEGORY TARGETING ===
  @ApiPropertyOptional({ description: 'Applicable category IDs', type: [String] })
  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  applicableCategories?: string[];

  @ApiPropertyOptional({ description: 'Excluded category IDs', type: [String] })
  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  excludedCategories?: string[];

  @ApiPropertyOptional({ description: 'Applicable subcategory IDs', type: [String] })
  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  applicableSubcategories?: string[];

  @ApiPropertyOptional({ description: 'Category-specific discounts', type: [CategoryDiscountDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CategoryDiscountDto)
  categoryDiscounts?: CategoryDiscountDto[];

  @ApiPropertyOptional({
    description: 'Enable category-based eligibility checks',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  categoryEligibility?: boolean;

  // === ENHANCED USAGE LIMITS ===
  @ApiPropertyOptional({
    description: 'Maximum usage per user (enhanced version of perUserLimit)',
    minimum: 1,
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  maxUsagePerUser?: number;

  @ApiPropertyOptional({
    description: 'Maximum usage per day globally',
    minimum: 1,
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  maxUsagePerDay?: number;

  @ApiPropertyOptional({
    description: 'Cooldown period in hours between usages for same user',
    minimum: 0,
    default: 0,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  cooldownPeriodHours?: number;

  // === ADVANCED FEATURES ===
  @ApiPropertyOptional({
    description: 'Tiered discounts based on order value',
    type: [TieredDiscountDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TieredDiscountDto)
  tieredDiscounts?: TieredDiscountDto[];

  @ApiPropertyOptional({ description: 'Recurring validity pattern', enum: RecurringType })
  @IsOptional()
  @IsEnum(RecurringType)
  recurringValidity?: RecurringType;

  @ApiPropertyOptional({ description: 'Applicable product variant IDs', type: [String] })
  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  variantEligibility?: string[];

  // === ANALYTICS & TRACKING ===
  @ApiPropertyOptional({
    description: 'Enable detailed usage tracking and analytics',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  trackDetailedUsage?: boolean;

  @ApiPropertyOptional({ description: 'Campaign tags for analytics', type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  campaignTags?: string[];

  @ApiPropertyOptional({ description: 'Affiliate code for tracking' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  affiliateCode?: string;

  @ApiPropertyOptional({
    description: 'User tiers eligible for this coupon',
    type: [String],
    enum: UserTier,
  })
  @IsOptional()
  @IsArray()
  @IsEnum(UserTier, { each: true })
  userTiers?: UserTier[];

  // === METADATA ===
  @ApiPropertyOptional({ description: 'Additional metadata for the coupon' })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}
