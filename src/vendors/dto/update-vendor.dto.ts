import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  MaxLength,
  IsEmail,
  IsNumber,
  IsArray,
  IsMongoId,
  Min,
  IsBoolean,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class BusinessHoursDto {
  @ApiPropertyOptional({ description: 'Whether the business is open on this day', example: true })
  @IsOptional()
  @IsBoolean()
  isOpen?: boolean;

  @ApiPropertyOptional({
    description: 'Whether the business is open 24 hours on this day',
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  is24Hours?: boolean;

  @ApiPropertyOptional({ description: 'Opening time in HH:MM AM/PM format', example: '09:00 AM' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  openTime?: string;

  @ApiPropertyOptional({ description: 'Closing time in HH:MM AM/PM format', example: '10:00 PM' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  closeTime?: string;
}

export class BusinessHoursScheduleDto {
  @ApiPropertyOptional({ description: 'Monday business hours' })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessHoursDto)
  monday?: BusinessHoursDto;

  @ApiPropertyOptional({ description: 'Tuesday business hours' })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessHoursDto)
  tuesday?: BusinessHoursDto;

  @ApiPropertyOptional({ description: 'Wednesday business hours' })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessHoursDto)
  wednesday?: BusinessHoursDto;

  @ApiPropertyOptional({ description: 'Thursday business hours' })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessHoursDto)
  thursday?: BusinessHoursDto;

  @ApiPropertyOptional({ description: 'Friday business hours' })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessHoursDto)
  friday?: BusinessHoursDto;

  @ApiPropertyOptional({ description: 'Saturday business hours' })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessHoursDto)
  saturday?: BusinessHoursDto;

  @ApiPropertyOptional({ description: 'Sunday business hours' })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessHoursDto)
  sunday?: BusinessHoursDto;
}

export class UpdateVendorDto {
  @ApiPropertyOptional({ description: 'Title of the vendor', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  title?: string;

  @ApiPropertyOptional({ description: 'Arabic title of the vendor', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  arabicTitle?: string;

  @ApiPropertyOptional({ description: 'Avatar image URL' })
  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @ApiPropertyOptional({ description: 'Description of the vendor', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ description: 'Arabic description of the vendor', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  arabicDescription?: string;

  @ApiPropertyOptional({ description: 'Contact phone number', maxLength: 20 })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  contactNum?: string;

  @ApiPropertyOptional({ description: 'Contact email address', maxLength: 100 })
  @IsOptional()
  @IsEmail()
  @MaxLength(100)
  contactEmail?: string;

  @ApiPropertyOptional({ description: 'Business address', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  businessAddress?: string;

  @ApiPropertyOptional({ description: 'Minimum order amount in AED', minimum: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minimumOrderAmount?: number;

  @ApiPropertyOptional({
    description: 'Business categories',
    type: [String],
    example: ['Restaurant', 'Fast Food'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  businessCategories?: string[];

  @ApiPropertyOptional({ description: 'KYC document ID' })
  @IsOptional()
  @IsMongoId()
  kyc_id?: string;

  @ApiPropertyOptional({ description: 'Business hours schedule for all days of the week' })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessHoursScheduleDto)
  businessHours?: BusinessHoursScheduleDto;

  @ApiPropertyOptional({
    description: 'Status of the vendor',
    enum: ['pending', 'active', 'rejected', 'suspended', 'inactive'],
  })
  @IsOptional()
  @IsString()
  status?: string;
}
