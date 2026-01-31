import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsString,
  IsMongoId,
  IsOptional,
  IsArray,
  IsNumber,
  Min,
  ValidateNested,
  IsIP,
  IsObject,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';
import { GeoLocation, DeviceFingerprint } from '../schemas/coupon-usage-history.schema';
import { UserTier } from '../schemas/coupon.schema';

export class CartItemDto {
  @ApiProperty({ description: 'Product ID' })
  @IsMongoId()
  @IsNotEmpty()
  productId!: string;

  @ApiProperty({ description: 'Vendor ID' })
  @IsMongoId()
  @IsNotEmpty()
  vendorId!: string;

  @ApiProperty({ description: 'Quantity' })
  @IsNumber()
  @Min(1)
  quantity!: number;

  @ApiProperty({ description: 'Unit price' })
  @IsNumber()
  @Min(0)
  unitPrice!: number;

  @ApiProperty({ description: 'Total price for this item' })
  @IsNumber()
  @Min(0)
  totalPrice!: number;
}

export class ApplyCouponDto {
  @ApiProperty({ description: 'User ID' })
  @IsMongoId()
  @IsNotEmpty()
  userId!: string;

  @ApiProperty({ description: 'Coupon code' })
  @IsString()
  @IsNotEmpty()
  couponCode!: string;

  @ApiProperty({ description: 'Cart items', type: [CartItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CartItemDto)
  cartItems!: CartItemDto[];

  @ApiProperty({ description: 'Cart subtotal' })
  @IsNumber()
  @Min(0)
  cartSubtotal!: number;

  @ApiPropertyOptional({ description: 'Shipping cost' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  shippingCost?: number;

  // === OPTIONAL FRAUD DETECTION FIELDS ===
  @ApiPropertyOptional({ description: 'User IP address for fraud detection' })
  @IsOptional()
  @ValidateIf((o: any) => o.ipAddress && o.ipAddress !== '')
  @IsIP(undefined, { message: 'ipAddress must be a valid IP address' })
  ipAddress?: string;

  @ApiPropertyOptional({ description: 'User agent string for device fingerprinting' })
  @IsOptional()
  @ValidateIf((o: any) => o.userAgent && o.userAgent !== '')
  @IsString()
  userAgent?: string;

  @ApiPropertyOptional({ description: 'Session ID for tracking' })
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiPropertyOptional({ description: 'Geographic location data' })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => Object)
  geoLocation?: GeoLocation;

  @ApiPropertyOptional({ description: 'Device fingerprint data' })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => Object)
  deviceFingerprint?: DeviceFingerprint;

  // === ENHANCED CONTEXT ===
  @ApiPropertyOptional({ description: 'User tier level for eligibility' })
  @IsOptional()
  @ValidateIf((o: any) => o.userTier && typeof o.userTier === 'string' && o.userTier !== '')
  @IsString()
  userTier?: UserTier;

  @ApiPropertyOptional({ description: "Is this the user's first order" })
  @IsOptional()
  isFirstOrder?: boolean;

  @ApiPropertyOptional({ description: 'User account age in days' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  accountAge?: number;

  @ApiPropertyOptional({ description: 'Number of previous orders' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  previousOrderCount?: number;

  @ApiPropertyOptional({ description: 'When the cart was created' })
  @IsOptional()
  cartCreatedAt?: Date;

  @ApiPropertyOptional({ description: 'Affiliate or promo code that led to this usage' })
  @IsOptional()
  @IsString()
  affiliateCode?: string;

  @ApiPropertyOptional({ description: 'Channel where coupon was promoted' })
  @IsOptional()
  @IsString()
  promoChannel?: string;

  @ApiPropertyOptional({ description: 'Additional metadata' })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CouponApplicationResultDto {
  @ApiProperty({ description: 'Whether coupon is valid' })
  valid!: boolean;

  @ApiProperty({ description: 'Discount amount applied' })
  discountAmount!: number;

  @ApiProperty({ description: 'New cart total after discount' })
  newTotal!: number;

  @ApiProperty({ description: 'Result message' })
  message!: string;

  @ApiPropertyOptional({ description: 'Free shipping applied' })
  freeShipping?: boolean;

  @ApiPropertyOptional({ description: 'Base amount on which discount was applied' })
  appliedOnAmount?: number;

  @ApiPropertyOptional({ description: 'BOGO items details' })
  bogoItems?: {
    productId: string;
    quantity: number;
    unitPrice: number;
  }[];

  // === FRAUD DETECTION RESULTS ===
  @ApiPropertyOptional({ description: 'Fraud risk level' })
  fraudRisk?: string;

  @ApiPropertyOptional({ description: 'Fraud score (0-100)' })
  fraudScore?: number;

  @ApiPropertyOptional({ description: 'Fraud warnings for user' })
  fraudWarnings?: string[];

  @ApiPropertyOptional({ description: 'Whether transaction requires manual review' })
  requiresReview?: boolean;

  @ApiPropertyOptional({ description: 'Usage history ID for tracking' })
  usageHistoryId?: string;

  // === ENHANCED VALIDATION INFO ===
  @ApiPropertyOptional({ description: 'Remaining usage count for user' })
  remainingUsage?: number;

  @ApiPropertyOptional({ description: 'Next allowed usage time' })
  nextAllowedUsage?: Date;

  @ApiPropertyOptional({ description: 'Category-specific discount breakdown' })
  categoryDiscounts?: Array<{
    categoryId: string;
    discountAmount: number;
    discountType: string;
  }>;

  @ApiPropertyOptional({ description: 'Items that were eligible for discount' })
  eligibleItems?: Array<{
    productId: string;
    discountAmount: number;
  }>;

  @ApiPropertyOptional({ description: 'Items that were not eligible for discount' })
  ineligibleItems?: Array<{
    productId: string;
    reason: string;
  }>;
}
