import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsNotEmpty, IsNumber, IsBoolean } from 'class-validator';
import { PaymentStatus } from '../schemas';
import { PaymentEventType, PaymentEventSource } from '../schemas';

export class UpdatePaymentStatusDto {
  @ApiProperty({ description: 'New payment status', enum: PaymentStatus })
  @IsEnum(PaymentStatus)
  status!: PaymentStatus;

  @ApiPropertyOptional({ description: 'Reason for status change' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ description: 'User ID who triggered the change' })
  @IsOptional()
  @IsString()
  triggeredBy?: string;

  @ApiPropertyOptional({ description: 'External transaction ID' })
  @IsOptional()
  @IsString()
  externalTransactionId?: string;

  @ApiPropertyOptional({ description: 'MyFatoorah payment ID' })
  @IsOptional()
  @IsString()
  paymentId?: string;

  @ApiPropertyOptional({ description: 'MyFatoorah invoice ID' })
  @IsOptional()
  @IsString()
  invoiceId?: string;

  @ApiPropertyOptional({ description: 'Failure reason if status is failed' })
  @IsOptional()
  @IsString()
  failureReason?: string;

  @ApiPropertyOptional({ description: 'Gateway response data', type: Object })
  @IsOptional()
  gatewayResponse?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Additional metadata', type: Object })
  @IsOptional()
  metadata?: Record<string, any>;
}

export class CreatePaymentStatusHistoryDto {
  @ApiProperty({ description: 'Payment ID' })
  @IsString()
  @IsNotEmpty()
  paymentId!: string;

  @ApiProperty({ description: 'Order ID' })
  @IsString()
  @IsNotEmpty()
  orderId!: string;

  @ApiProperty({ description: 'Customer ID' })
  @IsString()
  @IsNotEmpty()
  customerId!: string;

  @ApiProperty({ description: 'Event type', enum: PaymentEventType })
  @IsEnum(PaymentEventType)
  eventType!: PaymentEventType;

  @ApiProperty({ description: 'Event source', enum: PaymentEventSource })
  @IsEnum(PaymentEventSource)
  eventSource!: PaymentEventSource;

  @ApiPropertyOptional({ description: 'Previous payment status', enum: PaymentStatus })
  @IsOptional()
  @IsEnum(PaymentStatus)
  previousStatus?: PaymentStatus;

  @ApiProperty({ description: 'New payment status', enum: PaymentStatus })
  @IsEnum(PaymentStatus)
  newStatus!: PaymentStatus;

  @ApiProperty({ description: 'Payment amount in cents', example: 99900 })
  @IsNumber()
  amountCents!: number;

  @ApiPropertyOptional({ description: 'Currency', example: 'KWD', default: 'KWD' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ description: 'Reason for event' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ description: 'Event description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'User ID who triggered the event' })
  @IsOptional()
  @IsString()
  triggeredBy?: string;

  @ApiPropertyOptional({ description: 'External transaction ID' })
  @IsOptional()
  @IsString()
  externalTransactionId?: string;

  @ApiPropertyOptional({ description: 'Webhook event ID' })
  @IsOptional()
  @IsString()
  webhookEventId?: string;

  @ApiPropertyOptional({ description: 'Processing time in milliseconds' })
  @IsOptional()
  @IsNumber()
  processingTimeMs?: number;

  @ApiPropertyOptional({ description: 'Whether event was processed successfully', default: true })
  @IsOptional()
  @IsBoolean()
  isSuccessful?: boolean;

  @ApiPropertyOptional({ description: 'Error message if event failed' })
  @IsOptional()
  @IsString()
  errorMessage?: string;

  @ApiPropertyOptional({ description: 'Event-specific data', type: Object })
  @IsOptional()
  eventData?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Gateway response data', type: Object })
  @IsOptional()
  gatewayResponse?: Record<string, any>;

  @ApiPropertyOptional({ description: 'IP address of request origin' })
  @IsOptional()
  @IsString()
  ipAddress?: string;

  @ApiPropertyOptional({ description: 'User agent if applicable' })
  @IsOptional()
  @IsString()
  userAgent?: string;

  @ApiPropertyOptional({ description: 'Additional metadata', type: Object })
  @IsOptional()
  metadata?: Record<string, any>;
}
