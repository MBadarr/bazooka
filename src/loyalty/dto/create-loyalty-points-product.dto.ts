import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, IsBoolean, Min, Max, MaxLength } from 'class-validator';
import { Transform, Type } from 'class-transformer';

export class CreateLoyaltyPointsProductDto {
  @ApiProperty({
    description: 'Amount in currency (e.g., KD)',
    example: 1,
    minimum: 0.01,
    maximum: 10000,
    type: 'number',
  })
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Amount must be a valid number with max 2 decimal places' }
  )
  @Min(0.01, { message: 'Amount must be greater than 0' })
  @Max(10000, { message: 'Amount cannot exceed 10,000' })
  amount!: number;

  @ApiProperty({
    description: 'Points to be awarded for this amount',
    example: 100,
    minimum: 1,
    maximum: 1000000,
    type: 'number',
  })
  @Type(() => Number)
  @IsNumber({}, { message: 'Points must be a valid integer' })
  @Min(1, { message: 'Points must be at least 1' })
  @Max(1000000, { message: 'Points cannot exceed 1,000,000' })
  points!: number;

  @ApiProperty({
    description: 'Discount percentage for bulk purchases',
    example: 10,
    required: false,
    minimum: 0,
    maximum: 100,
    type: 'number',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Discount percentage must be a valid number with max 2 decimal places' }
  )
  @Min(0, { message: 'Discount percentage cannot be negative' })
  @Max(100, { message: 'Discount percentage cannot exceed 100' })
  discountPercentage?: number = 0;

  @ApiProperty({
    description: 'Whether this product is currently available',
    example: true,
    required: false,
    type: 'boolean',
  })
  @IsOptional()
  @IsBoolean({ message: 'isActive must be a boolean value' })
  isActive?: boolean = true;

  @ApiProperty({
    description: 'Optional description for the points product',
    example: 'Basic points package - Great value for money',
    required: false,
    maxLength: 500,
    type: 'string',
  })
  @IsOptional()
  @IsString({ message: 'Description must be a string' })
  @MaxLength(500, { message: 'Description cannot exceed 500 characters' })
  @Transform(({ value }) => value?.trim())
  description?: string;

  @ApiProperty({
    description: 'Sort order for displaying products (lower numbers appear first)',
    example: 1,
    required: false,
    minimum: 0,
    maximum: 9999,
    type: 'number',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Sort order must be a valid integer' })
  @Min(0, { message: 'Sort order cannot be negative' })
  @Max(9999, { message: 'Sort order cannot exceed 9999' })
  sortOrder?: number = 0;
}
