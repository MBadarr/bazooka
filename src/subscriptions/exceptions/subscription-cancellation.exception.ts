import { BadRequestException } from '@nestjs/common';

export class SubscriptionCancellationException extends BadRequestException {
  constructor(reason: string, subscriptionId?: string) {
    const message = subscriptionId
      ? `Cannot cancel subscription ${subscriptionId}: ${reason}`
      : `Cannot cancel subscription: ${reason}`;

    super({
      code: 'SUBSCRIPTION_CANCELLATION_ERROR',
      message,
      statusCode: 400,
      details: {
        subscriptionId,
        reason,
      },
    });
  }
}
