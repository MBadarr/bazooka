import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsMongoId,
  MaxLength,
  IsDate,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { IsValidNewArrivalsPromotionId } from './validators/new-arrivals-promotion.validator';

export class CreateBannerDto {
  @ApiProperty({ maxLength: 255 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  title!: string;

  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  arabicTitle?: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  description?: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  arabicDescription?: string;

  @ApiProperty({ description: 'Banner image URL' })
  @IsString()
  @IsNotEmpty()
  imageUrl!: string;

  @ApiProperty({ description: 'Vendor ObjectId' })
  @IsMongoId()
  vendorId!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  newArrivals?: boolean;

  @ApiPropertyOptional({
    description:
      'Promotion ObjectId - Required if newArrivals is false, must be empty if newArrivals is true',
  })
  @IsOptional()
  @IsValidNewArrivalsPromotionId()
  promotionId?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiProperty({ description: 'Banner start date' })
  @IsDate()
  @Type(() => Date)
  bannerStartDate!: Date;

  @ApiProperty({ description: 'Banner end date' })
  @IsDate()
  @Type(() => Date)
  bannerEndDate!: Date;
}
