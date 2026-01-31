import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Decorator to inject vendor's subscription features into controller method
 */
export const SubscriptionFeatures = createParamDecorator((data: unknown, ctx: ExecutionContext) => {
  const request = ctx.switchToHttp().getRequest();
  return request.subscriptionFeatures || {};
});

/**
 * Decorator to inject vendor's subscription plan details into controller method
 */
export const SubscriptionPlan = createParamDecorator((data: unknown, ctx: ExecutionContext) => {
  const request = ctx.switchToHttp().getRequest();
  return request.subscriptionPlan || null;
});

/**
 * Decorator to inject vendor ID from authenticated user
 */
export const VendorId = createParamDecorator((data: unknown, ctx: ExecutionContext) => {
  const request = ctx.switchToHttp().getRequest();
  return request.user?.id;
});
