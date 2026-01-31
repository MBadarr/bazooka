import { BadRequestException } from '@nestjs/common';

export class PaymentProcessingException extends BadRequestException {
  constructor(message: string, paymentId?: string, details?: any) {
    super({
      code: 'PAYMENT_PROCESSING_ERROR',
      message: `Payment processing failed: ${message}`,
      statusCode: 400,
      details: {
        paymentId,
        ...details,
      },
    });
  }
}
