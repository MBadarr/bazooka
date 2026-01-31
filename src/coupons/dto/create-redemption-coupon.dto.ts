import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsMongoId, IsNumber, Min } from 'class-validator';

export class CreateRedemptionCouponDto {
  @ApiProperty({
    description: 'Product ID for which coupon is being created',
    example: '507f1f77bcf86cd799439012',
  })
  @IsNotEmpty()
  @IsString()
  @IsMongoId()
  productId!: string;

  @ApiProperty({ description: 'Number of points to redeem', minimum: 1, example: 100 })
  @IsNotEmpty()
  @IsNumber()
  @Min(1)
  redemptionPoints!: number;
}
