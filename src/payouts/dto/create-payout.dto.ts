import { IsNumber, IsOptional, IsString, IsEnum } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PayoutMethod } from '../schemas/payout.schema';

export class CreatePayoutDto {
  @ApiPropertyOptional({
    description: 'Gross amount',
    example: 1000.0,
  })
  @IsOptional()
  @IsNumber()
  grossAmount?: number;

  @ApiPropertyOptional({
    description: 'Commission amount',
    example: 100.0,
  })
  @IsOptional()
  @IsNumber()
  commission?: number;

  @ApiPropertyOptional({
    description: 'Net amount',
    example: 900.0,
  })
  @IsOptional()
  @IsNumber()
  netAmount?: number;

  @ApiPropertyOptional({
    description: 'Transaction ID',
    example: 'TXN123456789',
  })
  @IsOptional()
  @IsString()
  transactionId?: string;

  @ApiPropertyOptional({
    description: 'Processing fee',
    example: 10.0,
  })
  @IsOptional()
  @IsNumber()
  processingFee?: number;

  @ApiPropertyOptional({
    description: 'Payout method',
    enum: PayoutMethod,
    example: PayoutMethod.BANK_TRANSFER,
  })
  @IsOptional()
  @IsEnum(PayoutMethod)
  payoutMethod?: PayoutMethod;
}
