/**
 * EXAMPLE: How to integrate subscription feature access into the Products Controller
 *
 * This file shows how to modify the existing products controller to enforce
 * subscription plan limits and feature access.
 */

import { Body, Controller, Post, UseGuards, UsePipes, ValidationPipe, Req } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { VendorGuard } from '../../auth/vendor.guard';
import { FeatureAccessGuard, RequireProductLimit } from '../guards/feature-access.guard';
import { SubscriptionDataInterceptor } from '../interceptors/subscription-data.interceptor';
import { UseInterceptors } from '@nestjs/common';

// Example of how the Products Controller should be modified:

@Controller('products')
@UseGuards(JwtAuthGuard)
@UseInterceptors(SubscriptionDataInterceptor) // Inject subscription data
export class ProductsControllerExample {
  /**
   * EXAMPLE 1: Product Creation with Subscription Limit Check
   *
   * This endpoint will automatically check if the vendor can add more products
   * based on their subscription plan limits.
   */
  @Post()
  @UseGuards(VendorGuard, FeatureAccessGuard)
  @RequireProductLimit() // This decorator enforces product limit check
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async createProduct(@Body() createProductDto: any, @Req() req: any) {
    const vendorId = req.user.id;

    // At this point, the FeatureAccessGuard has already verified:
    // 1. Vendor has an active subscription
    // 2. Vendor hasn't exceeded their product limit

    // Access subscription data injected by SubscriptionDataInterceptor
    const subscriptionFeatures = req.subscriptionFeatures;
    const subscriptionLimits = req.subscriptionLimits;

    console.log('Vendor subscription features:', subscriptionFeatures);
    console.log('Vendor subscription limits:', subscriptionLimits);

    // Proceed with product creation
    // return this.productsService.create(createProductDto, vendorId);
    return { message: 'Product would be created here' };
  }

  /**
   * EXAMPLE 2: Advanced Analytics Feature Check
   *
   * This endpoint requires the 'advanced_analytics' feature to be available
   * in the vendor's subscription plan.
   */
  @Post('analytics/advanced')
  @UseGuards(VendorGuard, FeatureAccessGuard)
  @RequireFeature('advanced_analytics') // Only available in Premium/Enterprise plans
  async getAdvancedAnalytics(@Req() req: any) {
    const vendorId = req.user.id;

    // This code will only execute if vendor has advanced_analytics feature
    // return this.analyticsService.getAdvancedAnalytics(vendorId);
    return { message: 'Advanced analytics data would be returned here' };
  }

  /**
   * EXAMPLE 3: API Access Feature Check
   *
   * This endpoint requires the 'api_access' feature (Enterprise only)
   */
  @Post('api/export')
  @UseGuards(VendorGuard, FeatureAccessGuard)
  @RequireFeature('api_access') // Only available in Enterprise plan
  async exportProductsViaAPI(@Req() req: any) {
    const vendorId = req.user.id;

    // This code will only execute if vendor has API access
    // return this.productsService.exportForAPI(vendorId);
    return { message: 'API export would be processed here' };
  }

  /**
   * EXAMPLE 4: Manual Feature Check in Controller Logic
   *
   * Sometimes you need more complex logic based on subscription features
   */
  @Post('bulk-operations')
  @UseGuards(VendorGuard)
  @UseInterceptors(SubscriptionDataInterceptor)
  async bulkOperations(@Body() bulkDto: any, @Req() req: any) {
    const vendorId = req.user.id;
    const features = req.subscriptionFeatures;
    const limits = req.subscriptionLimits;

    // Manual feature checks
    if (bulkDto.operation === 'advanced_import' && !features.advanced_analytics) {
      throw new ForbiddenException('Advanced import requires Premium or Enterprise plan');
    }

    if (bulkDto.products?.length > 10 && !features.marketing_tools) {
      throw new ForbiddenException(
        'Bulk operations over 10 items require Premium or Enterprise plan'
      );
    }

    // Check product limits for bulk creation
    if (bulkDto.operation === 'create' && limits.maxProducts !== 'unlimited') {
      const currentCount = await this.getCurrentProductCount(vendorId);
      const newTotal = currentCount + bulkDto.products.length;

      if (newTotal > limits.maxProducts) {
        throw new ForbiddenException(
          `Cannot create ${bulkDto.products.length} products. ` +
            `Current: ${currentCount}, Limit: ${limits.maxProducts}, ` +
            `Would exceed by: ${newTotal - limits.maxProducts}`
        );
      }
    }

    // Proceed with bulk operation
    return { message: 'Bulk operation would be processed here' };
  }

  private async getCurrentProductCount(vendorId: string): Promise<number> {
    // Implementation would count current products for vendor
    return 0;
  }
}

/**
 * INTEGRATION STEPS FOR EXISTING CONTROLLERS:
 *
 * 1. Add imports:
 *    - FeatureAccessGuard, RequireFeature, RequireProductLimit
 *    - SubscriptionDataInterceptor
 *
 * 2. Add to controller class:
 *    @UseInterceptors(SubscriptionDataInterceptor)
 *
 * 3. For endpoints that create products:
 *    @UseGuards(VendorGuard, FeatureAccessGuard)
 *    @RequireProductLimit()
 *
 * 4. For endpoints that require specific features:
 *    @UseGuards(VendorGuard, FeatureAccessGuard)
 *    @RequireFeature('feature_name')
 *
 * 5. Access subscription data in methods:
 *    const features = req.subscriptionFeatures;
 *    const limits = req.subscriptionLimits;
 *    const plan = req.subscriptionPlan;
 *
 * AVAILABLE FEATURES TO CHECK:
 * - 'advanced_analytics' (Premium, Enterprise)
 * - 'priority_support' (Premium, Enterprise)
 * - 'custom_branding' (Premium, Enterprise)
 * - 'api_access' (Enterprise only)
 * - 'white_label' (Enterprise only)
 * - 'dedicated_manager' (Enterprise only)
 * - 'marketing_tools' (Premium, Enterprise)
 * - 'inventory_management' (Premium, Enterprise)
 * - 'advanced_reporting' (Enterprise only)
 *
 * BASIC FEATURES (available to all plans):
 * - 'basic_analytics'
 * - 'standard_support'
 * - 'mobile_app_access'
 * - 'order_management'
 * - 'customer_notifications'
 */

// Import statements needed for integration
import { ForbiddenException } from '@nestjs/common';
import { RequireFeature } from '../guards/feature-access.guard';
