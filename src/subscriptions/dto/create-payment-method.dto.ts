import { ApiProperty } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsBoolean,
  ValidateNested,
  IsObject,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentMethodType } from '../enums/payment-method-type.enum';

class CardDetailsDto {
  @ApiProperty({ description: 'Last four digits of the card', example: '1234' })
  @IsString()
  last_four!: string;

  @ApiProperty({
    description: 'Card brand',
    enum: ['visa', 'mastercard', 'amex', 'discover', 'other'],
  })
  @IsEnum(['visa', 'mastercard', 'amex', 'discover', 'other'])
  brand!: string;

  @ApiProperty({ description: 'Card expiry month', example: 12 })
  @IsInt()
  @Min(1)
  @Max(12)
  @Type(() => Number)
  exp_month!: number;

  @ApiProperty({ description: 'Card expiry year', example: 2025 })
  @IsInt()
  @Min(2000)
  @Max(2100)
  @Type(() => Number)
  exp_year!: number;

  @ApiProperty({ description: 'Card holder name', required: false })
  @IsOptional()
  @IsString()
  holder_name?: string;
}

class BankDetailsDto {
  @ApiProperty({ description: 'Bank name' })
  @IsString()
  bank_name!: string;

  @ApiProperty({ description: 'Account holder name' })
  @IsString()
  account_holder!: string;

  @ApiProperty({ description: 'Last four digits of account number' })
  @IsString()
  account_number_last_four!: string;

  @ApiProperty({ description: 'Routing number', required: false })
  @IsOptional()
  @IsString()
  routing_number?: string;
}

class WalletDetailsDto {
  @ApiProperty({
    description: 'Wallet type',
    enum: ['apple_pay', 'google_pay', 'samsung_pay', 'paypal', 'other'],
  })
  @IsEnum(['apple_pay', 'google_pay', 'samsung_pay', 'paypal', 'other'])
  wallet_type!: string;

  @ApiProperty({ description: 'Wallet ID' })
  @IsString()
  wallet_id!: string;

  @ApiProperty({ description: 'Email associated with wallet', required: false })
  @IsOptional()
  @IsString()
  email?: string;
}

class BillingAddressDto {
  @ApiProperty({ description: 'Street address', required: false })
  @IsOptional()
  @IsString()
  street?: string;

  @ApiProperty({ description: 'City', required: false })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiProperty({ description: 'State', required: false })
  @IsOptional()
  @IsString()
  state?: string;

  @ApiProperty({ description: 'Postal code', required: false })
  @IsOptional()
  @IsString()
  postal_code?: string;

  @ApiProperty({ description: 'Country', required: false, default: 'KW' })
  @IsOptional()
  @IsString()
  country?: string;
}

export class CreatePaymentMethodDto {
  @ApiProperty({
    description: 'Payment method type',
    enum: PaymentMethodType,
    example: PaymentMethodType.CREDIT_CARD,
  })
  @IsEnum(PaymentMethodType)
  type!: PaymentMethodType;

  @ApiProperty({ description: 'MyFatoorah payment method ID' })
  @IsString()
  myfatoorah_payment_method_id!: string;

  @ApiProperty({
    description: 'Whether this should be the default payment method',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  is_default?: boolean;

  @ApiProperty({ description: 'Card details (required for card payments)', required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => CardDetailsDto)
  card_details?: CardDetailsDto;

  @ApiProperty({ description: 'Bank details (required for bank transfers)', required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => BankDetailsDto)
  bank_details?: BankDetailsDto;

  @ApiProperty({ description: 'Wallet details (required for digital wallets)', required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => WalletDetailsDto)
  wallet_details?: WalletDetailsDto;

  @ApiProperty({ description: 'Billing address', required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => BillingAddressDto)
  billing_address?: BillingAddressDto;

  @ApiProperty({ description: 'Additional metadata', required: false })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
