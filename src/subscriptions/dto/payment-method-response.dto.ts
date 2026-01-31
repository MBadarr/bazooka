import { ApiProperty } from '@nestjs/swagger';
import { PaymentMethodType } from '../enums/payment-method-type.enum';

class CardDetailsResponseDto {
  @ApiProperty({ description: 'Last four digits of the card', example: '1234' })
  last_four!: string;

  @ApiProperty({
    description: 'Card brand',
    enum: ['visa', 'mastercard', 'amex', 'discover', 'other'],
  })
  brand!: string;

  @ApiProperty({ description: 'Card expiry month', example: 12 })
  exp_month!: number;

  @ApiProperty({ description: 'Card expiry year', example: 2025 })
  exp_year!: number;

  @ApiProperty({ description: 'Card holder name', required: false })
  holder_name?: string;
}

class BankDetailsResponseDto {
  @ApiProperty({ description: 'Bank name' })
  bank_name!: string;

  @ApiProperty({ description: 'Account holder name' })
  account_holder!: string;

  @ApiProperty({ description: 'Last four digits of account number' })
  account_number_last_four!: string;

  @ApiProperty({ description: 'Routing number', required: false })
  routing_number?: string;
}

class WalletDetailsResponseDto {
  @ApiProperty({
    description: 'Wallet type',
    enum: ['apple_pay', 'google_pay', 'samsung_pay', 'paypal', 'other'],
  })
  wallet_type!: string;

  @ApiProperty({ description: 'Wallet ID' })
  wallet_id!: string;

  @ApiProperty({ description: 'Email associated with wallet', required: false })
  email?: string;
}

class BillingAddressResponseDto {
  @ApiProperty({ description: 'Street address', required: false })
  street?: string;

  @ApiProperty({ description: 'City', required: false })
  city?: string;

  @ApiProperty({ description: 'State', required: false })
  state?: string;

  @ApiProperty({ description: 'Postal code', required: false })
  postal_code?: string;

  @ApiProperty({ description: 'Country', required: false })
  country?: string;
}

export class PaymentMethodResponseDto {
  @ApiProperty({ description: 'Payment method ID' })
  id!: string;

  @ApiProperty({ description: 'Vendor user ID' })
  vendor_id!: string;

  @ApiProperty({
    description: 'Payment method type',
    enum: PaymentMethodType,
  })
  type!: PaymentMethodType;

  @ApiProperty({ description: 'MyFatoorah payment method ID' })
  myfatoorah_payment_method_id!: string;

  @ApiProperty({ description: 'Whether this is the default payment method' })
  is_default!: boolean;

  @ApiProperty({
    description: 'Payment method status',
    enum: ['active', 'inactive', 'expired', 'failed'],
  })
  status!: string;

  @ApiProperty({ description: 'Card details (for card payments)', required: false })
  card_details?: CardDetailsResponseDto;

  @ApiProperty({ description: 'Bank details (for bank transfers)', required: false })
  bank_details?: BankDetailsResponseDto;

  @ApiProperty({ description: 'Wallet details (for digital wallets)', required: false })
  wallet_details?: WalletDetailsResponseDto;

  @ApiProperty({ description: 'Billing address', required: false })
  billing_address?: BillingAddressResponseDto;

  @ApiProperty({ description: 'Last successful transaction date', required: false })
  last_used_at?: Date;

  @ApiProperty({ description: 'Number of failed transactions' })
  failed_transaction_count!: number;

  @ApiProperty({ description: 'Display name for the payment method' })
  display_name!: string;

  @ApiProperty({ description: 'Whether the payment method is expired' })
  is_expired!: boolean;

  @ApiProperty({ description: 'Additional metadata', required: false })
  metadata?: Record<string, unknown>;

  @ApiProperty({ description: 'Creation timestamp' })
  createdAt!: Date;

  @ApiProperty({ description: 'Last update timestamp' })
  updatedAt!: Date;
}
