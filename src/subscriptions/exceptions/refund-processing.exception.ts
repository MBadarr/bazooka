import { BadRequestException } from '@nestjs/common';

export class RefundProcessingException extends BadRequestException {
  constructor(message: string, invoiceId?: string, refundAmount?: number) {
    super({
      code: 'REFUND_PROCESSING_ERROR',
      message: `Refund processing failed: ${message}`,
      statusCode: 400,
      details: {
        invoiceId,
        refundAmount,
      },
    });
  }
}
