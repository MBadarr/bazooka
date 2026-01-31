import { NotFoundException } from '@nestjs/common';

export class SubscriptionNotFoundException extends NotFoundException {
  constructor(subscriptionId?: string) {
    const message = subscriptionId
      ? `Subscription with ID ${subscriptionId} not found`
      : 'Subscription not found';

    super({
      code: 'SUBSCRIPTION_NOT_FOUND',
      message,
      statusCode: 404,
    });
  }
}
