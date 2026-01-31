import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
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
  @ApiProperty({ description: 'Whether the business is open on this day', example: true })
  @IsBoolean()
  @IsNotEmpty()
  isOpen!: boolean;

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
  @ApiProperty({ description: 'Monday business hours' })
  @ValidateNested()
  @Type(() => BusinessHoursDto)
  monday!: BusinessHoursDto;

  @ApiProperty({ description: 'Tuesday business hours' })
  @ValidateNested()
  @Type(() => BusinessHoursDto)
  tuesday!: BusinessHoursDto;

  @ApiProperty({ description: 'Wednesday business hours' })
  @ValidateNested()
  @Type(() => BusinessHoursDto)
  wednesday!: BusinessHoursDto;

  @ApiProperty({ description: 'Thursday business hours' })
  @ValidateNested()
  @Type(() => BusinessHoursDto)
  thursday!: BusinessHoursDto;

  @ApiProperty({ description: 'Friday business hours' })
  @ValidateNested()
  @Type(() => BusinessHoursDto)
  friday!: BusinessHoursDto;

  @ApiProperty({ description: 'Saturday business hours' })
  @ValidateNested()
  @Type(() => BusinessHoursDto)
  saturday!: BusinessHoursDto;

  @ApiProperty({ description: 'Sunday business hours' })
  @ValidateNested()
  @Type(() => BusinessHoursDto)
  sunday!: BusinessHoursDto;
}

export class CreateVendorDto {
  @ApiProperty({ description: 'Title of the vendor', maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  title!: string;

  @ApiProperty({ description: 'Arabic title of the vendor', maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  arabicTitle!: string;

  @ApiProperty({ description: 'Description of the vendor', maxLength: 500 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  description!: string;

  @ApiProperty({ description: 'Arabic description of the vendor', maxLength: 500 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  arabicDescription!: string;

  @ApiProperty({ description: 'Avatar image URL' })
  @IsString()
  avatarUrl!: string;

  @ApiProperty({ description: 'Contact email address', maxLength: 100 })
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(100)
  contactEmail!: string;

  @ApiProperty({ description: 'Contact phone number', maxLength: 20 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  contactNum!: string;

  @ApiProperty({ description: 'Business address', maxLength: 500 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  businessAddress!: string;

  @ApiProperty({ description: 'Minimum order amount in AED', minimum: 0 })
  @IsNumber()
  @IsNotEmpty()
  @Min(0)
  minimumOrderAmount!: number;

  @ApiProperty({
    description: 'Business categories',
    type: [String],
    example: ['Restaurant', 'Fast Food'],
  })
  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty()
  businessCategories!: string[];

  @ApiProperty({ description: 'KYC document ID' })
  @IsMongoId()
  @IsNotEmpty()
  kyc_id!: string;

  @ApiProperty({ description: 'Business hours schedule for all days of the week' })
  @ValidateNested()
  @Type(() => BusinessHoursScheduleDto)
  @IsNotEmpty()
  businessHours!: BusinessHoursScheduleDto;
}
