import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsEnum, IsString, IsBoolean } from 'class-validator';
import { Transform } from 'class-transformer';

export class SubscriptionPlanQueryDto {
  @ApiProperty({
    description: 'Filter by plan status',
    enum: ['active', 'inactive', 'archived'],
    required: false,
  })
  @IsOptional()
  @IsEnum(['active', 'inactive', 'archived'])
  status?: string;

  @ApiProperty({
    description: 'Filter by plan type',
    enum: ['basic', 'premium', 'enterprise', 'custom'],
    required: false,
  })
  @IsOptional()
  @IsEnum(['basic', 'premium', 'enterprise', 'custom'])
  plan_type?: string;

  @ApiProperty({
    description: 'Filter by popular plans only',
    required: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  is_popular?: boolean;

  @ApiProperty({
    description: 'Filter by premium plans only',
    required: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  is_premium?: boolean;

  @ApiProperty({
    description: 'Filter by enterprise plans only',
    required: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  is_enterprise?: boolean;

  @ApiProperty({
    description: 'Search by plan name (English or Arabic)',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim())
  search?: string;

  @ApiProperty({
    description: 'Sort field',
    enum: ['name_en', 'monthly_price', 'yearly_price', 'sort_order', 'createdAt'],
    default: 'sort_order',
    required: false,
  })
  @IsOptional()
  @IsEnum(['name_en', 'monthly_price', 'yearly_price', 'sort_order', 'createdAt'])
  sort_by?: string = 'sort_order';

  @ApiProperty({
    description: 'Sort order',
    enum: ['asc', 'desc'],
    default: 'asc',
    required: false,
  })
  @IsOptional()
  @IsEnum(['asc', 'desc'])
  sort_order?: string = 'asc';
}
