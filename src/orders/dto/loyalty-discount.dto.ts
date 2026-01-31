import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNumber, IsPositive, Min, IsArray, ValidateNested, IsMongoId, IsNotEmpty, IsOptional} from 'class-validator';
import { Type } from 'class-transformer';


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

export class LoyaltyDiscountDto {
  @ApiProperty({
    description: 'User ID',
    example: '65f1c2a0e6a4e5b1a1c3d5e7',
  })
  @IsString()
  userId!: string;

  @ApiProperty({
    description: 'Total payment amount in KWD',
    example: 100.5,
  })
  @IsNumber()
  @IsPositive()
  totalPayment!: number;

  @ApiProperty({
    description: 'Applied loyalty points',
    example: 150,
  })
  @IsNumber()
  @Min(0)
  appliedLoyaltyPoints!: number;

  @ApiProperty({ description: 'Cart items', type: [CartItemDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CartItemDto)
  cartItems?: CartItemDto[];
}

export class DiscountedCartItemDto {
  @ApiProperty({ description: 'Product ID' })
  productId!: string;

  @ApiProperty({ description: 'Vendor ID' })
  vendorId!: string;

  @ApiProperty({ description: 'Quantity' })
  quantity!: number;

  @ApiProperty({ description: 'Original unit price in KWD' })
  originalUnitPrice!: number;

  @ApiProperty({ description: 'Original total price in KWD' })
  originalTotalPrice!: number;

  @ApiProperty({ description: 'Discount amount applied to this item in KWD' })
  discountAmount!: number;

  @ApiProperty({ description: 'Updated unit price after discount in KWD' })
  updatedUnitPrice!: number;

  @ApiProperty({ description: 'Updated total price after discount in KWD' })
  updatedTotalPrice!: number;
}

export class LoyaltyDiscountResponseDto {
  @ApiProperty({
    description: 'User ID',
    example: '65f1c2a0e6a4e5b1a1c3d5e7',
  })
  userId!: string;

  @ApiProperty({
    description: 'Total payment amount in KWD',
    example: 100.5,
  })
  totalPayment!: number;

  @ApiProperty({
    description: 'Applied loyalty points',
    example: 150,
  })
  appliedLoyaltyPoints!: number;

  @ApiProperty({
    description: 'Available loyalty points for user',
    example: 850,
  })
  availableLoyaltyPoints!: number;

  @ApiProperty({
    description: 'Calculated discount amount in KWD',
    example: 2.0,
  })
  discountAmount!: number;

  @ApiProperty({
    description: 'Final payable amount after discount',
    example: 98.5,
  })
  finalPayableAmount!: number;

  @ApiProperty({
    description: 'Points used for discount calculation',
    example: 100,
  })
  pointsUsed!: number;

  @ApiProperty({
    description: 'Remaining points after discount',
    example: 750,
  })
  remainingPoints!: number;

  @ApiProperty({
    description: 'Cart items with discount distribution',
    type: [DiscountedCartItemDto],
    required: false,
  })
  items?: DiscountedCartItemDto[];

  @ApiProperty({
    description: 'Success status',
    example: true,
  })
  success!: boolean;

  @ApiProperty({
    description: 'Response message',
    example: 'Discount calculated successfully',
  })
  message!: string;
}
