import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsBoolean, IsNumber, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export class VendorListingDto {
  @ApiPropertyOptional({
    description: 'Filter by featured products (null, true, false)',
    enum: [null, true, false],
    example: null,
  })
  @IsOptional()
  @Type(() => Boolean)
  isFeatured?: boolean | null;

  @ApiPropertyOptional({
    description: 'Filter by on-sale products (null, true, false)',
    enum: [null, true, false],
    example: null,
  })
  @IsOptional()
  @Type(() => Boolean)
  onSale?: boolean | null;

  @ApiPropertyOptional({
    description: 'Page number for pagination',
    minimum: 1,
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    description: 'Number of vendors per page',
    minimum: 1,
    maximum: 10,
    default: 4,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(10)
  limit?: number = 4;
}

export class VendorProductDto {
  @ApiProperty({ description: 'Product ID' })
  id!: string;

  @ApiProperty({ description: 'Product title' })
  title!: string;

  @ApiPropertyOptional({ description: 'Product Arabic title' })
  arabicTitle?: string;

  @ApiProperty({ description: 'Product price' })
  price!: number;

  @ApiPropertyOptional({ description: 'Product sale price' })
  salePrice?: number;

  @ApiProperty({ description: 'Product images' })
  images!: string[];

  @ApiProperty({ description: 'Product rating' })
  rating!: number;

  @ApiProperty({ description: 'Product total ratings' })
  totalRatings!: number;

  @ApiProperty({ description: 'Is product featured' })
  isFeatured!: boolean;

  @ApiProperty({ description: 'Is product on sale' })
  onSale!: boolean;

  @ApiProperty({ description: 'Product created date' })
  createdAt!: Date;
}

export class VendorInfoDto {
  @ApiProperty({ description: 'Vendor ID' })
  id!: string;

  @ApiProperty({ description: 'Vendor title' })
  title!: string;

  @ApiProperty({ description: 'Vendor Arabic title' })
  arabicTitle!: string;

  @ApiPropertyOptional({ description: 'Vendor description' })
  description?: string;

  @ApiPropertyOptional({ description: 'Vendor avatar URL' })
  avatarUrl?: string;

  @ApiProperty({ description: 'Vendor rating' })
  rating!: number;

  @ApiProperty({ description: 'Vendor total ratings' })
  totalRatings!: number;

  @ApiProperty({ description: 'Vendor status' })
  status!: string;

  @ApiProperty({ description: 'Vendor products', type: [VendorProductDto] })
  products!: VendorProductDto[];

  @ApiProperty({ description: 'Total products count for this vendor' })
  totalProducts!: number;
}

export class VendorListingResponseDto {
  @ApiProperty({ description: 'List of vendors with their products', type: [VendorInfoDto] })
  vendors!: VendorInfoDto[];

  @ApiProperty({ description: 'Pagination information' })
  pagination!: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}
