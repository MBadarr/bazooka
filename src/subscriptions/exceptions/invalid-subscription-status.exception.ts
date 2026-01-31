import { BadRequestException } from '@nestjs/common';

export class InvalidSubscriptionStatusException extends BadRequestException {
  constructor(currentStatus: string, requiredStatus?: string, action?: string) {
    let message = `Invalid subscription status: ${currentStatus}`;

    if (requiredStatus && action) {
      message += `. Status must be ${requiredStatus} to ${action}`;
    } else if (action) {
      message += ` for action: ${action}`;
    }

    super({
      code: 'INVALID_SUBSCRIPTION_STATUS',
      message,
      statusCode: 400,
      details: {
        currentStatus,
        requiredStatus,
        action,
      },
    });
  }
}
