import { IsString, IsOptional, IsBoolean, IsNumber } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateCategoryDto {
  @ApiProperty({
    description: 'Category title',
    example: 'Electronics',
  })
  @IsString()
  title!: string;

  @ApiPropertyOptional({
    description: 'Category description',
    example: 'Electronic devices and gadgets',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    description: 'Arabic title for the category',
    example: 'إلكترونيات',
  })
  @IsOptional()
  @IsString()
  arabicTitle?: string;

  @ApiPropertyOptional({
    description: 'Arabic description for the category',
    example: 'الأجهزة الإلكترونية والأدوات',
  })
  @IsOptional()
  @IsString()
  arabicDescription?: string;

  @ApiPropertyOptional({
    description: 'URL of the category icon',
    example: 'https://example.com/icons/electronics.png',
  })
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @ApiPropertyOptional({
    description: 'URL-friendly slug for the category',
    example: 'electronics',
  })
  @IsOptional()
  @IsString()
  slug?: string;

  @ApiPropertyOptional({
    description: 'Whether the category is active',
    example: true,
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    description: 'Sort order for category display',
    example: 1,
    default: 0,
  })
  @IsOptional()
  @IsNumber()
  sortOrder?: number;
}
