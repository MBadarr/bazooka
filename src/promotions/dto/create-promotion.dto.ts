import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDate,
  IsEnum,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { DiscountType, PromotionTargetType, PromotionType } from '../schemas/promotions.schema';
import { IsValidDiscountValue } from '../decorators/discount-validation.decorator';

export class PromotionTargetDto {
  @ApiProperty({ enum: PromotionTargetType })
  @IsEnum(PromotionTargetType)
  targetType!: PromotionTargetType;

  @ApiProperty({ description: 'Target ObjectId (product/category/subcategory/vendor)' })
  @IsMongoId()
  targetId!: string;
}

export class CreatePromotionDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  arabicTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  arabicDescription?: string;

  @ApiProperty({ enum: DiscountType })
  @IsEnum(DiscountType)
  discountType!: DiscountType;

  @ApiProperty({
    description: 'Discount value: 0-100 for PERCENTAGE discounts',
    example: 20,
  })
  @IsNumber()
  @Min(0)
  @IsValidDiscountValue()
  discountValue!: number;

  @ApiPropertyOptional({ type: [PromotionTargetDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PromotionTargetDto)
  targets?: PromotionTargetDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  stackable?: boolean;

  @ApiPropertyOptional({ description: 'Minimum order amount (in cents)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minOrderAmountCents?: number;

  @ApiPropertyOptional({ description: 'Priority (higher runs first)' })
  @IsOptional()
  @IsNumber()
  priority?: number;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  promotionStartAt!: Date;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  promotionEndAt!: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiProperty({ enum: PromotionType })
  @IsEnum(PromotionType)
  promotionType!: PromotionType;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, string>;

  // Admin/Sub-admin must provide vendorId explicitly; vendor role must NOT
  @ApiPropertyOptional({ description: 'Vendor ObjectId (required for admin/sub_admin)' })
  @IsOptional()
  @IsMongoId()
  vendorId?: string;
}
