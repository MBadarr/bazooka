import { ApiProperty } from '@nestjs/swagger';
import { PublicCouponDto } from './public-coupon.dto';

export enum CouponStatus {
  AVAILABLE = 'available',
  USED = 'used',
  EXPIRED = 'expired',
}

export class UserCouponStatusDto extends PublicCouponDto {
  @ApiProperty({
    enum: CouponStatus,
    description: 'Current status of the coupon for the user',
    example: CouponStatus.AVAILABLE,
  })
  status!: CouponStatus;

  @ApiProperty({
    description: 'Number of times this coupon has been used by the user',
    example: 0,
  })
  userUsageCount!: number;

  @ApiProperty({
    description: 'Maximum number of times this coupon can be used by the user',
    example: 1,
  })
  userUsageLimit!: number;

  @ApiProperty({
    description: 'Whether the coupon is available for use by this user',
    example: true,
  })
  isAvailableForUser!: boolean;

  @ApiProperty({
    description: 'Reason why coupon is not available (if applicable)',
    example: null,
  })
  unavailabilityReason?: string;
}
