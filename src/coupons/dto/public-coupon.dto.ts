import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CouponType, BOGOConfig } from '../schemas/coupon.schema';

export class PublicCouponDto {
  @ApiProperty({ description: 'Coupon ID' })
  id!: string;

  @ApiProperty({ description: 'Unique coupon code' })
  code!: string;

  @ApiPropertyOptional({ description: 'Coupon description' })
  description?: string;

  @ApiProperty({
    description: 'Type of coupon',
    enum: CouponType,
  })
  type!: CouponType;

  @ApiPropertyOptional({ description: 'Discount' })
  discount?: number;

  @ApiProperty({ description: 'Applicable product IDs', type: [String] })
  applicableProducts!: string[];

  @ApiProperty({ description: 'Applicable vendor IDs', type: [String] })
  applicableVendors!: string[];

  @ApiProperty({ description: 'Applicable user IDs', type: [String] })
  applicableUsers!: string[];

  @ApiProperty({ description: 'Minimum order value required' })
  minOrderValue!: number;

  @ApiPropertyOptional({ description: 'Maximum usage count' })
  maxUsage?: number;

  @ApiProperty({ description: 'Number of times used' })
  usageCount!: number;

  @ApiPropertyOptional({ description: 'Usage limit per user' })
  perUserLimit?: number;

  @ApiProperty({ description: 'Coupon valid from date' })
  validFrom!: Date;

  @ApiProperty({ description: 'Coupon valid to date' })
  validTo!: Date;

  @ApiProperty({ description: 'Whether coupon is active' })
  isActive!: boolean;

  @ApiPropertyOptional({ description: 'BOGO configuration' })
  bogoConfig?: BOGOConfig;

  @ApiPropertyOptional({ description: 'Free shipping threshold' })
  freeShippingThreshold?: number;

  @ApiProperty({ description: 'Creation date' })
  createdAt!: Date;

  @ApiProperty({ description: 'Last update date' })
  updatedAt!: Date;
}
