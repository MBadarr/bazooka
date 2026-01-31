import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsEnum,
  IsBoolean,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';

class SubscriptionPlanFeaturesDto {
  @ApiProperty({
    description: 'Maximum number of products or "unlimited"',
    example: 50,
  })
  @IsNotEmpty()
  max_products!: number | 'unlimited';

  @ApiProperty({ description: 'Analytics access', default: false })
  @IsBoolean()
  analytics!: boolean;

  @ApiProperty({ description: 'Priority support access', default: false })
  @IsBoolean()
  priority_support!: boolean;

  @ApiProperty({ description: 'Custom branding access', default: false })
  @IsBoolean()
  custom_branding!: boolean;

  @ApiProperty({ description: 'API access', default: false })
  @IsBoolean()
  api_access!: boolean;

  @ApiProperty({ description: 'Dedicated manager access', default: false })
  @IsBoolean()
  dedicated_manager!: boolean;

  @ApiProperty({ description: 'White label solution access', default: false })
  @IsBoolean()
  white_label!: boolean;

  @ApiProperty({ description: 'Advanced reporting access', default: false })
  @IsBoolean()
  advanced_reporting!: boolean;

  @ApiProperty({ description: 'Marketing tools access', default: false })
  @IsOptional()
  @IsBoolean()
  marketing_tools?: boolean;

  @ApiProperty({ description: 'Inventory management access', default: false })
  @IsOptional()
  @IsBoolean()
  inventory_management?: boolean;
}

export class CreateSubscriptionPlanDto {
  @ApiProperty({ description: 'Plan name in English', example: 'Basic Plan' })
  @IsString()
  @IsNotEmpty()
  @Transform(({ value }) => value?.trim())
  name_en!: string;

  @ApiProperty({ description: 'Plan name in Arabic', example: 'الخطة الأساسية' })
  @IsString()
  @IsNotEmpty()
  @Transform(({ value }) => value?.trim())
  name_ar!: string;

  @ApiProperty({
    description: 'Plan description in English',
    example: 'Perfect for small businesses getting started',
  })
  @IsString()
  @IsNotEmpty()
  @Transform(({ value }) => value?.trim())
  description_en!: string;

  @ApiProperty({
    description: 'Plan description in Arabic',
    example: 'مثالية للشركات الصغيرة التي تبدأ',
  })
  @IsString()
  @IsNotEmpty()
  @Transform(({ value }) => value?.trim())
  description_ar!: string;

  @ApiProperty({
    description: 'Unique plan identifier (auto-generated from name_en if not provided)',
    example: 'basic-plan',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim()?.toLowerCase())
  slug?: string;

  @ApiProperty({ description: 'Monthly price in KWD', example: 29.99, minimum: 0 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Monthly price must be non-negative' })
  monthly_price!: number;

  @ApiProperty({ description: 'Yearly price in KWD', example: 299.99, minimum: 0 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Yearly price must be non-negative' })
  yearly_price!: number;

  @ApiProperty({ description: 'Currency code', default: 'KWD' })
  @IsOptional()
  @IsEnum(['KWD'])
  currency?: string = 'KWD';

  @ApiProperty({
    description: 'Trial period in days',
    example: 14,
    required: false,
    minimum: 0,
  })
  @IsOptional()
  @IsNumber({}, { message: 'Trial period must be a number' })
  @Min(0, { message: 'Trial period must be non-negative' })
  trial_period_days?: number;

  @ApiProperty({ description: 'Plan features and capabilities' })
  @ValidateNested()
  @Type(() => SubscriptionPlanFeaturesDto)
  features!: SubscriptionPlanFeaturesDto;

  @ApiProperty({
    description: 'Plan type for predefined feature validation',
    enum: ['basic', 'premium', 'enterprise', 'custom'],
    default: 'custom',
  })
  @IsOptional()
  @IsEnum(['basic', 'premium', 'enterprise', 'custom'])
  plan_type?: string = 'custom';

  @ApiProperty({ description: 'Whether this is a premium plan', default: false })
  @IsOptional()
  @IsBoolean()
  is_premium?: boolean = false;

  @ApiProperty({ description: 'Whether this plan is marked as popular', default: false })
  @IsOptional()
  @IsBoolean()
  is_popular?: boolean = false;

  @ApiProperty({ description: 'Whether this is an enterprise plan', default: false })
  @IsOptional()
  @IsBoolean()
  is_enterprise?: boolean = false;

  @ApiProperty({ description: 'Plan color for UI display', default: '#007bff' })
  @IsOptional()
  @IsString()
  color?: string = '#007bff';

  @ApiProperty({
    description: 'Plan icon identifier',
    enum: ['basic', 'premium', 'enterprise'],
    default: 'basic',
  })
  @IsOptional()
  @IsEnum(['basic', 'premium', 'enterprise'])
  icon?: string = 'basic';

  @ApiProperty({ description: 'Sort order for plan display', default: 0 })
  @IsOptional()
  @IsNumber()
  sort_order?: number = 0;
}
