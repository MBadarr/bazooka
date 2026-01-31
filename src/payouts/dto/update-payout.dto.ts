import { PartialType } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CreatePayoutDto } from './create-payout.dto';
import { PayoutStatus } from '../schemas/payout.schema';

export class UpdatePayoutDto extends PartialType(CreatePayoutDto) {
  @ApiPropertyOptional({
    description: 'Payout status',
    enum: PayoutStatus,
    example: PayoutStatus.APPROVED,
  })
  @IsOptional()
  @IsEnum(PayoutStatus)
  status?: PayoutStatus;

  @ApiPropertyOptional({
    description: 'Transaction ID',
    example: 'EDD',
  })
  @IsOptional()
  @IsString()
  transactionId?: string;
}
