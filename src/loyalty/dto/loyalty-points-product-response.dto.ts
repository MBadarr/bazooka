import { ApiProperty } from '@nestjs/swagger';

export class LoyaltyPointsProductDto {
  @ApiProperty({
    description: 'Unique identifier for the loyalty points product',
    example: '507f1f77bcf86cd799439011',
    type: 'string',
  })
  id!: string;

  @ApiProperty({
    description: 'Amount in currency (e.g., KD)',
    example: 1,
    type: 'number',
  })
  amount!: number;

  @ApiProperty({
    description: 'Points to be awarded for this amount',
    example: 100,
    type: 'number',
  })
  points!: number;

  @ApiProperty({
    description: 'Discount percentage for bulk purchases',
    example: 10,
    type: 'number',
  })
  discountPercentage!: number;

  @ApiProperty({
    description: 'Whether this product is currently available',
    example: true,
    type: 'boolean',
  })
  isActive!: boolean;

  @ApiProperty({
    description: 'Description of the points product',
    example: 'Basic points package - Great value for money',
    type: 'string',
    nullable: true,
  })
  description?: string;

  @ApiProperty({
    description: 'Sort order for displaying products',
    example: 1,
    type: 'number',
  })
  sortOrder!: number;

  @ApiProperty({
    description: 'Creation timestamp',
    example: '2024-01-15T10:30:00.000Z',
    type: 'string',
    format: 'date-time',
  })
  createdAt!: Date;

  @ApiProperty({
    description: 'Last update timestamp',
    example: '2024-01-15T10:30:00.000Z',
    type: 'string',
    format: 'date-time',
  })
  updatedAt!: Date;
}

export class LoyaltyPointsProductResponseDto {
  @ApiProperty({
    description: 'Indicates if the operation was successful',
    example: true,
    type: 'boolean',
  })
  success!: boolean;

  @ApiProperty({
    description: 'Response message',
    example: 'Loyalty points product retrieved successfully',
    type: 'string',
  })
  message!: string;

  @ApiProperty({
    description: 'Array of loyalty points products',
    type: [LoyaltyPointsProductDto],
  })
  data!: LoyaltyPointsProductDto[];
}

export class LoyaltyPointsProductListResponseDto {
  @ApiProperty({
    description: 'Indicates if the operation was successful',
    example: true,
    type: 'boolean',
  })
  success!: boolean;

  @ApiProperty({
    description: 'Response message',
    example: 'Loyalty points products retrieved successfully',
    type: 'string',
  })
  message!: string;

  @ApiProperty({
    description: 'Array of loyalty points products',
    type: [LoyaltyPointsProductDto],
  })
  data!: LoyaltyPointsProductDto[];
}

export class PublicLoyaltyPointsProductDto {
  @ApiProperty({
    description: 'Unique identifier for the loyalty points product',
    example: '507f1f77bcf86cd799439011',
    type: 'string',
  })
  id!: string;

  @ApiProperty({
    description: 'Amount in currency (e.g., KD)',
    example: 1,
    type: 'number',
  })
  amount!: number;

  @ApiProperty({
    description: 'Points to be awarded for this amount',
    example: 100,
    type: 'number',
  })
  points!: number;

  @ApiProperty({
    description: 'Discount percentage for bulk purchases',
    example: 10,
    type: 'number',
  })
  discountPercentage!: number;

  @ApiProperty({
    description: 'Description of the points product',
    example: 'Basic points package - Great value for money',
    type: 'string',
    nullable: true,
  })
  description?: string;

  @ApiProperty({
    description: 'Sort order for displaying products',
    example: 1,
    type: 'number',
  })
  sortOrder!: number;
}

export class PublicLoyaltyPointsProductResponseDto {
  @ApiProperty({
    description: 'Indicates if the operation was successful',
    example: true,
    type: 'boolean',
  })
  success!: boolean;

  @ApiProperty({
    description: 'Response message',
    example: 'Available loyalty points products retrieved successfully',
    type: 'string',
  })
  message!: string;

  @ApiProperty({
    description: 'Array of available loyalty points products',
    type: [PublicLoyaltyPointsProductDto],
  })
  data!: PublicLoyaltyPointsProductDto[];
}
