import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ForbiddenException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  VendorSubscription,
  VendorSubscriptionDocument,
} from '../schemas/vendor-subscription.schema';

@Injectable()
export class SubscriptionOwnershipGuard implements CanActivate {
  private readonly logger = new Logger(SubscriptionOwnershipGuard.name);

  constructor(
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;
    const params = request.params;

    // Only apply to vendor users
    if (!user?.roles?.includes('vendor')) {
      return true; // Let other guards handle non-vendor access
    }

    // Extract subscription ID from various possible parameter names
    const subscriptionId = params.id || params.subscriptionId || params.subscription_id;

    if (!subscriptionId) {
      // If no subscription ID in params, this guard doesn't apply
      return true;
    }

    try {
      // Check if the subscription belongs to the current vendor
      const subscription = await this.subscriptionModel
        .findById(subscriptionId)
        .select('vendor_id')
        .lean();

      if (!subscription) {
        throw new NotFoundException('Subscription not found');
      }

      if (subscription.vendor_id.toString() !== user.id) {
        this.logger.warn(
          `Vendor ${user.id} attempted to access subscription ${subscriptionId} owned by ${subscription.vendor_id}`
        );
        throw new ForbiddenException('You can only access your own subscriptions');
      }

      return true;
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof ForbiddenException) {
        throw error;
      }

      this.logger.error('Error in subscription ownership validation:', error);
      throw new ForbiddenException('Unable to validate subscription ownership');
    }
  }
}
