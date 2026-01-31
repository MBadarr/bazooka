import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsNumber, IsBoolean, IsString, IsObject } from 'class-validator';

export class CreatePaymentFromOrderDto {
  @ApiProperty({
    description: 'Payment method ID from MyFatoorah (0 to show gateway list)',
    example: 0,
    required: false,
  })
  @IsOptional()
  @IsNumber()
  paymentMethodId?: number;

  @ApiProperty({
    description: 'Enable multi-vendor payment splitting',
    example: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  enableMultipleVendors?: boolean;

  @ApiProperty({
    description: 'Inventory reservation ID',
    example: 'res_123456789',
    required: false,
  })
  @IsOptional()
  @IsString()
  reservationId?: string;

  @ApiProperty({
    description: 'Additional metadata for the payment',
    example: { source: 'mobile_app', campaign: 'summer_sale' },
    required: false,
  })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}
