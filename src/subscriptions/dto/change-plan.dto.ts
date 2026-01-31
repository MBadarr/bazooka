import { IsEnum, IsOptional, IsString, IsDateString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BillingCycle } from '../enums/billing-cycle.enum';

export class ChangePlanDto {
  @ApiProperty({ description: 'New subscription plan ID' })
  @IsString()
  newPlanId!: string;

  @ApiPropertyOptional({
    description: 'New billing cycle',
    enum: BillingCycle,
  })
  @IsOptional()
  @IsEnum(BillingCycle)
  newBillingCycle?: BillingCycle;

  @ApiPropertyOptional({
    description: 'Effective date for the change (ISO string)',
    example: '2024-01-01T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  effectiveDate?: string;

  @ApiPropertyOptional({
    description: 'Proration behavior',
    enum: ['immediate', 'next_cycle'],
    default: 'immediate',
  })
  @IsOptional()
  @IsEnum(['immediate', 'next_cycle'])
  prorationBehavior?: 'immediate' | 'next_cycle';
}
