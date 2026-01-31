import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsEmail, IsNumber, IsOptional, IsBoolean } from 'class-validator';

export class CreateTokenizedPaymentMethodDto {
  @ApiProperty({
    description: 'Customer full name',
    example: 'John Doe',
  })
  @IsString()
  customerName!: string;

  @ApiProperty({
    description: 'Customer email address',
    example: 'john.doe@example.com',
  })
  @IsEmail()
  customerEmail!: string;

  @ApiPropertyOptional({
    description: 'Customer mobile number in international format',
    example: '+96512345678',
  })
  @IsOptional()
  @IsString()
  customerMobile?: string;

  @ApiProperty({
    description: 'MyFatoorah payment method ID',
    example: 1,
  })
  @IsNumber()
  paymentMethodId!: number;

  @ApiProperty({
    description: 'Credit card number',
    example: '4111111111111111',
  })
  @IsString()
  cardNumber!: string;

  @ApiProperty({
    description: 'Card expiry month (MM)',
    example: '12',
  })
  @IsString()
  expiryMonth!: string;

  @ApiProperty({
    description: 'Card expiry year (YYYY)',
    example: '2025',
  })
  @IsString()
  expiryYear!: string;

  @ApiProperty({
    description: 'Card security code (CVV)',
    example: '123',
  })
  @IsString()
  securityCode!: string;

  @ApiPropertyOptional({
    description: 'Whether to save the token for future use',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  saveToken?: boolean;

  @ApiPropertyOptional({
    description: 'Whether to bypass 3D Secure authentication',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  bypass3DS?: boolean;
}

export class CreateRecurringSubscriptionDto {
  @ApiProperty({
    description: 'Subscription ID to setup recurring payment for',
    example: '507f1f77bcf86cd799439011',
  })
  @IsString()
  subscriptionId!: string;

  @ApiPropertyOptional({
    description: 'Whether to use a stored payment token',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  useStoredToken?: boolean;

  @ApiPropertyOptional({
    description: 'Specific token ID to use for recurring payment',
  })
  @IsOptional()
  @IsString()
  tokenId?: string;
}

export class CardInfoDto {
  @ApiProperty({
    description: 'Masked card number',
    example: '411111******1111',
  })
  number!: string;

  @ApiProperty({
    description: 'Card expiry month',
    example: '12',
  })
  expiryMonth!: string;

  @ApiProperty({
    description: 'Card expiry year',
    example: '2025',
  })
  expiryYear!: string;

  @ApiProperty({
    description: 'Card brand',
    example: 'Visa',
  })
  brand!: string;
}

export class TokenizedPaymentResponseDto {
  @ApiProperty({
    description: 'Unique token identifier',
    example: 'tok_1234567890',
  })
  tokenId!: string;

  @ApiProperty({
    description: 'Payment token for future transactions',
    example: 'pm_1234567890abcdef',
  })
  token!: string;

  @ApiProperty({
    description: 'Card information',
    type: CardInfoDto,
  })
  cardInfo!: CardInfoDto;

  @ApiProperty({
    description: 'Customer reference ID',
    example: '507f1f77bcf86cd799439011',
  })
  customerReference!: string;

  @ApiProperty({
    description: 'Token creation timestamp',
  })
  createdAt!: Date;
}

export class RecurringSubscriptionResponseDto {
  @ApiProperty({
    description: 'MyFatoorah recurring payment ID',
    example: 'rec_1234567890',
  })
  recurringId!: string;

  @ApiProperty({
    description: 'Associated subscription ID',
    example: '507f1f77bcf86cd799439011',
  })
  subscriptionId!: string;

  @ApiProperty({
    description: 'Next execution date in ISO format',
    example: '2024-02-01T00:00:00Z',
  })
  nextExecutionDate!: string;

  @ApiProperty({
    description: 'Interval type for recurring payments',
    enum: ['Days', 'Weeks', 'Months', 'Years'],
    example: 'Months',
  })
  intervalType!: string;

  @ApiProperty({
    description: 'Interval value (e.g., 1 for every 1 month)',
    example: 1,
  })
  intervalValue!: number;

  @ApiProperty({
    description: 'Invoice value for each recurring payment',
    example: 29.99,
  })
  invoiceValue!: number;

  @ApiProperty({
    description: 'Whether the recurring payment is active',
  })
  isActive!: boolean;
}

export class SubscriptionPaymentResultDto {
  @ApiProperty({
    description: 'Whether the payment was successful',
  })
  success!: boolean;

  @ApiPropertyOptional({
    description: 'MyFatoorah invoice ID if payment was processed',
  })
  invoiceId?: string;

  @ApiPropertyOptional({
    description: 'MyFatoorah payment ID if payment was processed',
  })
  paymentId?: string;

  @ApiPropertyOptional({
    description: 'Payment status',
  })
  status?: string;

  @ApiProperty({
    description: 'Result message',
  })
  message!: string;
}

export class TokenDeletionResponseDto {
  @ApiProperty({
    description: 'Success message',
  })
  message!: string;
}
