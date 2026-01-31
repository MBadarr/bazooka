import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsNumber, Min, IsOptional, IsDateString } from 'class-validator';
import { Transform } from 'class-transformer';

export class MarkInvoicePaidDto {
  @ApiProperty({ description: 'Amount that was paid' })
  @IsNotEmpty()
  @IsNumber()
  @Min(0.01)
  amountPaid!: number;

  @ApiProperty({ description: 'Payment method used' })
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => value?.trim())
  paymentMethod!: string;

  @ApiPropertyOptional({ description: 'Date when payment was received (defaults to now)' })
  @IsOptional()
  @IsDateString()
  paidAt?: string;

  @ApiPropertyOptional({ description: 'Additional notes about the payment' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim())
  notes?: string;
}
