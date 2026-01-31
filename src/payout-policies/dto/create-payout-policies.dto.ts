import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNumber } from 'class-validator';
import { PayoutFrequency } from '../schemas/payout-policies.schema';

export class CreatePayoutPoliciesDto {
  @ApiProperty({ description: 'Default commission rate' })
  @IsNumber()
  default_commission_rate!: number;

  @ApiProperty({ description: 'Processing fee' })
  @IsNumber()
  processing_fee!: number;

  @ApiProperty({
    description: 'Payout frequency',
    enum: PayoutFrequency,
    example: PayoutFrequency.Weekly,
  })
  @IsEnum(PayoutFrequency)
  payout_frequency!: PayoutFrequency;
}
