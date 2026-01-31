import { BadRequestException } from '@nestjs/common';

export class PaymentMethodRequiredException extends BadRequestException {
  constructor(action?: string) {
    const message = action
      ? `Payment method is required to ${action}`
      : 'Payment method is required';

    super({
      code: 'PAYMENT_METHOD_REQUIRED',
      message,
      statusCode: 400,
    });
  }
}
