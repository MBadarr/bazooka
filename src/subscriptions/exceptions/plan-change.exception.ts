import { BadRequestException } from '@nestjs/common';

export class PlanChangeException extends BadRequestException {
  constructor(reason: string, fromPlan?: string, toPlan?: string) {
    let message = `Plan change failed: ${reason}`;

    if (fromPlan && toPlan) {
      message += ` (from ${fromPlan} to ${toPlan})`;
    }

    super({
      code: 'PLAN_CHANGE_ERROR',
      message,
      statusCode: 400,
      details: {
        fromPlan,
        toPlan,
        reason,
      },
    });
  }
}
