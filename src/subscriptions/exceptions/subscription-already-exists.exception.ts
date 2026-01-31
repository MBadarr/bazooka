import { ConflictException } from '@nestjs/common';

export class SubscriptionAlreadyExistsException extends ConflictException {
  constructor(vendorId?: string) {
    const message = vendorId
      ? `Vendor ${vendorId} already has an active subscription`
      : 'An active subscription already exists';

    super({
      code: 'SUBSCRIPTION_ALREADY_EXISTS',
      message,
      statusCode: 409,
    });
  }
}
