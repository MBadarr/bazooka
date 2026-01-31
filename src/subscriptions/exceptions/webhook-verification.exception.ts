import { UnauthorizedException } from '@nestjs/common';

export class WebhookVerificationException extends UnauthorizedException {
  constructor(reason: string) {
    super({
      code: 'WEBHOOK_VERIFICATION_FAILED',
      message: `Webhook verification failed: ${reason}`,
      statusCode: 401,
    });
  }
}
