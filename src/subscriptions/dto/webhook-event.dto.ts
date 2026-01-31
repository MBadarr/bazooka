import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, IsObject, IsEnum } from 'class-validator';

export enum WebhookEventType {
  PAYMENT_SUCCESS = 'payment_success',
  PAYMENT_FAILED = 'payment_failed',
  PAYMENT_CANCELLED = 'payment_cancelled',
  REFUND_SUCCESS = 'refund_success',
  REFUND_FAILED = 'refund_failed',
  INVOICE_CREATED = 'invoice_created',
  INVOICE_EXPIRED = 'invoice_expired',
  SUBSCRIPTION_UPDATED = 'subscription_updated',
  UNKNOWN = 'unknown',
}

export class WebhookEventDto {
  @ApiProperty({
    description: 'Event type from MyFatoorah',
    enum: WebhookEventType,
    example: WebhookEventType.PAYMENT_SUCCESS,
  })
  @IsEnum(WebhookEventType)
  @IsOptional()
  eventType?: WebhookEventType;

  @ApiProperty({
    description: 'Provider event ID from MyFatoorah',
    example: 'evt_1234567890',
    required: false,
  })
  @IsString()
  @IsOptional()
  providerEventId?: string;

  @ApiProperty({
    description: 'Webhook payload data',
    type: 'object',
    additionalProperties: true,
    example: {
      Data: {
        InvoiceId: '12345',
        InvoiceStatus: 'Paid',
        InvoiceValue: 100.0,
        CustomerReference: '507f1f77bcf86cd799439011',
      },
    },
  } as any)
  @IsObject()
  payload!: Record<string, unknown>;
}

export class WebhookResponseDto {
  @ApiProperty({
    description: 'Whether the webhook was processed successfully',
    example: true,
  })
  success!: boolean;

  @ApiProperty({
    description: 'Response message',
    example: 'Webhook processed successfully',
  })
  message!: string;

  @ApiProperty({
    description: 'Event key for tracking',
    example: 'myfatoorah_evt_1234567890',
    required: false,
  })
  eventKey?: string;

  @ApiProperty({
    description: 'Processing timestamp',
    example: '2024-01-15T10:30:00Z',
    required: false,
  })
  processedAt?: string;
}

export class WebhookVerificationDto {
  @ApiProperty({
    description: 'Webhook signature for verification',
    example: 'sha256=abc123...',
  })
  @IsString()
  signature!: string;

  @ApiProperty({
    description: 'Raw webhook body',
    type: 'string',
    format: 'binary',
  })
  rawBody!: Buffer;
}
