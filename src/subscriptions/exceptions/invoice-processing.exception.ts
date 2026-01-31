import { BadRequestException } from '@nestjs/common';

export class InvoiceProcessingException extends BadRequestException {
  constructor(message: string, invoiceId?: string, details?: any) {
    super({
      code: 'INVOICE_PROCESSING_ERROR',
      message: `Invoice processing failed: ${message}`,
      statusCode: 400,
      details: {
        invoiceId,
        ...details,
      },
    });
  }
}
