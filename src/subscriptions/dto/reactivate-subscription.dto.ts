import { IsEnum, IsOptional, IsString, IsNumber } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { BillingCycle } from '../enums/billing-cycle.enum';

export class ReactivateSubscriptionDto {
  @ApiPropertyOptional({
    description: 'Plan ID to reactivate with (optional, uses current plan if not specified)',
  })
  @IsOptional()
  @IsString()
  planId?: string;

  @ApiPropertyOptional({
    description: 'Billing cycle for reactivation',
    enum: BillingCycle,
  })
  @IsOptional()
  @IsEnum(BillingCycle)
  billingCycle?: BillingCycle;

  @ApiPropertyOptional({ description: 'MyFatoorah payment method ID' })
  @IsOptional()
  @IsNumber()
  paymentMethodId?: number;
}
