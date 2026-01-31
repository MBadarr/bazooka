import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsNumber, IsObject } from 'class-validator';

export class RetryPaymentDto {
  @ApiProperty({
    description: 'Payment method ID for retry attempt',
    example: 1,
    required: false,
  })
  @IsOptional()
  @IsNumber()
  paymentMethodId?: number;

  @ApiProperty({
    description: 'Maximum number of retry attempts allowed',
    example: 3,
    required: false,
  })
  @IsOptional()
  @IsNumber()
  maxRetries?: number;

  @ApiProperty({
    description: 'Additional metadata for the retry attempt',
    example: { retryReason: 'customer_request', source: 'admin_panel' },
    required: false,
  })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}
