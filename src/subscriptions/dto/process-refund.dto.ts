import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsOptional, IsNumber, Min, IsBoolean } from 'class-validator';
import { Transform } from 'class-transformer';

export class ProcessRefundDto {
  @ApiPropertyOptional({
    description: 'Refund amount (if not provided, will refund the full paid amount)',
  })
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  amount?: number;

  @ApiProperty({ description: 'Reason for the refund' })
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => value?.trim())
  reason!: string;

  @ApiPropertyOptional({
    description: 'Whether to refund to the original payment method',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  refundToOriginalPayment?: boolean = true;
}
