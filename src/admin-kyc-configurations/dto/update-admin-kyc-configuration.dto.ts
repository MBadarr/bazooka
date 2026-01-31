import { IsString, IsBoolean, IsOptional, IsArray, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateAdminKycConfigurationDto {
  @ApiPropertyOptional({ description: 'Title of the KYC configuration', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  title?: string;

  @ApiPropertyOptional({ description: 'Arabic title of the KYC configuration', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  arabicTitle?: string;

  @ApiPropertyOptional({ description: 'Description of the KYC configuration', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({
    description: 'Arabic description of the KYC configuration',
    maxLength: 500,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  arabicDescription?: string;

  @ApiPropertyOptional({ description: 'Whether this KYC document is required' })
  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @ApiPropertyOptional({ description: 'Whether this KYC configuration is active' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    description: 'Array of image URLs for this KYC configuration',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  imageUrl?: string[];
}
