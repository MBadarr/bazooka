import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsBoolean, ValidateNested, IsObject, IsEnum } from 'class-validator';
import { Type } from 'class-transformer';

class CardDetailsDto {
  @ApiProperty({ description: 'Last four digits of the card', example: '1234' })
  @IsOptional()
  last_four?: string;

  @ApiProperty({
    description: 'Card brand',
    enum: ['visa', 'mastercard', 'amex', 'discover', 'other'],
  })
  @IsOptional()
  @IsEnum(['visa', 'mastercard', 'amex', 'discover', 'other'])
  brand?: string;

  @ApiProperty({ description: 'Card expiry month', example: 12 })
  @IsOptional()
  exp_month?: number;

  @ApiProperty({ description: 'Card expiry year', example: 2025 })
  @IsOptional()
  exp_year?: number;

  @ApiProperty({ description: 'Card holder name', required: false })
  @IsOptional()
  holder_name?: string;
}

class BankDetailsDto {
  @ApiProperty({ description: 'Bank name' })
  @IsOptional()
  bank_name?: string;

  @ApiProperty({ description: 'Account holder name' })
  @IsOptional()
  account_holder?: string;

  @ApiProperty({ description: 'Last four digits of account number' })
  @IsOptional()
  account_number_last_four?: string;

  @ApiProperty({ description: 'Routing number', required: false })
  @IsOptional()
  routing_number?: string;
}

class WalletDetailsDto {
  @ApiProperty({
    description: 'Wallet type',
    enum: ['apple_pay', 'google_pay', 'samsung_pay', 'paypal', 'other'],
  })
  @IsOptional()
  @IsEnum(['apple_pay', 'google_pay', 'samsung_pay', 'paypal', 'other'])
  wallet_type?: string;

  @ApiProperty({ description: 'Wallet ID' })
  @IsOptional()
  wallet_id?: string;

  @ApiProperty({ description: 'Email associated with wallet', required: false })
  @IsOptional()
  email?: string;
}

class BillingAddressDto {
  @ApiProperty({ description: 'Street address', required: false })
  @IsOptional()
  street?: string;

  @ApiProperty({ description: 'City', required: false })
  @IsOptional()
  city?: string;

  @ApiProperty({ description: 'State', required: false })
  @IsOptional()
  state?: string;

  @ApiProperty({ description: 'Postal code', required: false })
  @IsOptional()
  postal_code?: string;

  @ApiProperty({ description: 'Country', required: false, default: 'KW' })
  @IsOptional()
  country?: string;
}

export class UpdatePaymentMethodDto {
  @ApiProperty({
    description: 'Whether this should be the default payment method',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  is_default?: boolean;

  @ApiProperty({ description: 'Card details (for card payments)', required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => CardDetailsDto)
  card_details?: CardDetailsDto;

  @ApiProperty({ description: 'Bank details (for bank transfers)', required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => BankDetailsDto)
  bank_details?: BankDetailsDto;

  @ApiProperty({ description: 'Wallet details (for digital wallets)', required: false })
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
