import { IsString, IsOptional, IsBoolean, IsNumber, IsNotEmpty, IsMongoId } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateSubcategoryDto {
  @ApiProperty({
    description: 'Subcategory title',
    example: 'Fresh Produce',
  })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional({
    description: 'Subcategory description',
    example: 'Fresh fruits and vegetables',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    description: 'Arabic title for the subcategory',
    example: 'منتجات طازجة',
  })
  @IsOptional()
  @IsString()
  arabicTitle?: string;

  @ApiPropertyOptional({
    description: 'Arabic description for the subcategory',
    example: 'فواكه وخضروات طازجة',
  })
  @IsOptional()
  @IsString()
  arabicDescription?: string;

  @ApiProperty({
    description: 'Category ID that this subcategory belongs to',
    example: '68c828ba0f6a158498558996',
  })
  @IsMongoId()
  @IsNotEmpty()
  categoryId!: string;

  @ApiPropertyOptional({
    description: 'URL-friendly slug for the subcategory',
    example: 'fresh-produce',
  })
  @IsOptional()
  @IsString()
  slug?: string;

  @ApiPropertyOptional({
    description: 'Whether the subcategory is active',
    example: true,
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    description: 'Sort order for subcategory display',
    example: 1,
    default: 0,
  })
  @IsOptional()
  @IsNumber()
  sortOrder?: number;
}
