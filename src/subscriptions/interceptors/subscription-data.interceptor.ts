import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { SubscriptionFeatureAccessService } from '../services/subscription-feature-access.service';

@Injectable()
export class SubscriptionDataInterceptor implements NestInterceptor {
  constructor(private featureAccessService: SubscriptionFeatureAccessService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<any>> {
    const request = context.switchToHttp().getRequest();
    const vendorId = request.user?.id;

    if (vendorId && request.user?.role === 'vendor') {
      try {
        const planDetails = await this.featureAccessService.getVendorPlanDetails(vendorId);

        // Inject subscription data into request for use in controllers
        request.subscriptionFeatures = planDetails.features;
        request.subscriptionPlan = planDetails.plan;
        request.subscriptionLimits = planDetails.limits;
      } catch (error) {
        // Don't fail the request if subscription data can't be loaded
        request.subscriptionFeatures = {};
        request.subscriptionPlan = null;
        request.subscriptionLimits = { maxProducts: 0 };
      }
    }

    return next.handle();
  }
}
