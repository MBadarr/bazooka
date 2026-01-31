import { Injectable, CanActivate, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SubscriptionFeatureAccessService } from '../services/subscription-feature-access.service';

export const REQUIRED_FEATURE_KEY = 'requiredFeature';
export const REQUIRED_PRODUCT_LIMIT_KEY = 'requiresProductLimit';

/**
 * Decorator to require a specific subscription feature
 */
export const RequireFeature = (feature: string) => SetMetadata(REQUIRED_FEATURE_KEY, feature);

/**
 * Decorator to require product limit check
 */
export const RequireProductLimit = () => SetMetadata(REQUIRED_PRODUCT_LIMIT_KEY, true);

@Injectable()
export class FeatureAccessGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private featureAccessService: SubscriptionFeatureAccessService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredFeature = this.reflector.getAllAndOverride<string>(REQUIRED_FEATURE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const requiresProductLimit = this.reflector.getAllAndOverride<boolean>(
      REQUIRED_PRODUCT_LIMIT_KEY,
      [context.getHandler(), context.getClass()]
    );

    // If no feature requirements, allow access
    if (!requiredFeature && !requiresProductLimit) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const vendorId = request.user?.id;

    if (!vendorId) {
      return false;
    }

    // Check feature access if required
    if (requiredFeature) {
      await this.featureAccessService.enforceFeatureAccess(vendorId, requiredFeature);
    }

    // Check product limit if required
    if (requiresProductLimit) {
      await this.featureAccessService.enforceProductLimit(vendorId);
    }

    return true;
  }
}
