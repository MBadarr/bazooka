import { BadRequestException } from '@nestjs/common';

export class PlanNotAvailableException extends BadRequestException {
  constructor(planId?: string, reason?: string) {
    const message = planId
      ? `Plan ${planId} is not available${reason ? `: ${reason}` : ''}`
      : `Plan is not available${reason ? `: ${reason}` : ''}`;

    super({
      code: 'PLAN_NOT_AVAILABLE',
      message,
      statusCode: 400,
    });
  }
}
