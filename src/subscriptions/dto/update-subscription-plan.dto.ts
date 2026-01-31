import { PartialType, OmitType, ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsEnum } from 'class-validator';
import { CreateSubscriptionPlanDto } from './create-subscription-plan.dto';

export class UpdateSubscriptionPlanDto extends PartialType(
  OmitType(CreateSubscriptionPlanDto, ['slug'] as const)
) {
  @ApiProperty({
    description: 'Plan status',
    enum: ['active', 'inactive', 'archived'],
    required: false,
  })
  @IsOptional()
  @IsEnum(['active', 'inactive', 'archived'])
  status?: string;
}
