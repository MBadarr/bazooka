import { ApiProperty } from '@nestjs/swagger';

export class RedemptionCouponResponseDto {
  @ApiProperty({ description: 'Success status', example: true })
  success!: boolean;

  @ApiProperty({
    description: 'Response message',
    example: 'Coupon created successfully from redemption points',
  })
  message!: string;

  @ApiProperty({ description: 'Created coupon details' })
  coupon!: {
    id: string;
    code: string;
    type: string;
    discount: number;
    applicableProducts: string[];
    applicableUsers: string[];
    validFrom: Date;
    validTo: Date;
    isActive: boolean;
  };

  @ApiProperty({ description: 'Redemption details' })
  redemption!: {
    pointsRedeemed: number;
    currencyValue: number;
    conversionRate: number;
  };
}
