import { IsString, IsBoolean, IsOptional, IsArray, MaxLength, IsNotEmpty } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateAdminKycConfigurationDto {
  @ApiProperty({ description: 'Title of the KYC configuration', maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  title!: string;

  @ApiProperty({ description: 'Arabic title of the KYC configuration', maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  arabicTitle!: string;

  @ApiProperty({ description: 'Description of the KYC configuration', maxLength: 500 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  description!: string;

  @ApiProperty({ description: 'Arabic description of the KYC configuration', maxLength: 500 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  arabicDescription!: string;

  @ApiPropertyOptional({ description: 'Whether this KYC document is required', default: false })
  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @ApiPropertyOptional({ description: 'Whether this KYC configuration is active', default: true })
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
