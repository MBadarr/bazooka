import { ApiProperty } from '@nestjs/swagger';

export class SubscriptionPlanFeaturesResponseDto {
  @ApiProperty({ description: 'Maximum number of products or "unlimited"' })
  max_products!: number | 'unlimited';

  @ApiProperty({ description: 'Analytics access' })
  analytics!: boolean;

  @ApiProperty({ description: 'Priority support access' })
  priority_support!: boolean;

  @ApiProperty({ description: 'Custom branding access' })
  custom_branding!: boolean;

  @ApiProperty({ description: 'API access' })
  api_access!: boolean;

  @ApiProperty({ description: 'Dedicated manager access' })
  dedicated_manager!: boolean;

  @ApiProperty({ description: 'White label solution access' })
  white_label!: boolean;

  @ApiProperty({ description: 'Advanced reporting access' })
  advanced_reporting!: boolean;

  @ApiProperty({ description: 'Marketing tools access', required: false })
  marketing_tools?: boolean;

  @ApiProperty({ description: 'Inventory management access', required: false })
  inventory_management?: boolean;
}

export class SubscriptionPlanResponseDto {
  @ApiProperty({ description: 'Plan ID' })
  _id!: string;

  @ApiProperty({ description: 'Plan name in English' })
  name_en!: string;

  @ApiProperty({ description: 'Plan name in Arabic' })
  name_ar!: string;

  @ApiProperty({ description: 'Plan description in English' })
  description_en!: string;

  @ApiProperty({ description: 'Plan description in Arabic' })
  description_ar!: string;

  @ApiProperty({ description: 'Unique plan identifier' })
  slug!: string;

  @ApiProperty({ description: 'Monthly price in KWD' })
  monthly_price!: number;

  @ApiProperty({ description: 'Yearly price in KWD' })
  yearly_price!: number;

  @ApiProperty({ description: 'Currency code' })
  currency!: string;

  @ApiProperty({ description: 'Trial period in days', required: false })
  trial_period_days?: number;

  @ApiProperty({ description: 'Plan features and capabilities' })
  features!: SubscriptionPlanFeaturesResponseDto;

  @ApiProperty({ description: 'Plan status', enum: ['active', 'inactive', 'archived'] })
  status!: string;

  @ApiProperty({ description: 'Plan type', enum: ['basic', 'premium', 'enterprise', 'custom'] })
  plan_type!: string;

  @ApiProperty({ description: 'Whether this is a premium plan' })
  is_premium!: boolean;

  @ApiProperty({ description: 'Whether this plan is marked as popular' })
  is_popular!: boolean;

  @ApiProperty({ description: 'Whether this is an enterprise plan' })
  is_enterprise!: boolean;

  @ApiProperty({ description: 'Plan color for UI display' })
  color!: string;

  @ApiProperty({ description: 'Plan icon identifier' })
  icon!: string;

  @ApiProperty({ description: 'Sort order for plan display' })
  sort_order!: number;

  @ApiProperty({ description: 'User who created this plan' })
  created_by!: string;

  @ApiProperty({ description: 'User who last updated this plan', required: false })
  updated_by?: string;

  @ApiProperty({ description: 'Creation timestamp' })
  createdAt!: Date;

  @ApiProperty({ description: 'Last update timestamp' })
  updatedAt!: Date;
}
