import { Injectable, Logger, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  VendorSubscription,
  VendorSubscriptionDocument,
  SubscriptionPlan,
  SubscriptionPlanDocument,
} from '../schemas';
import { SubscriptionStatus } from '../enums/subscription-status.enum';

export interface FeatureAccessResult {
  hasAccess: boolean;
  reason?: string;
  currentUsage?: number;
  limit?: number | 'unlimited';
  planName?: string;
  planType?: string;
}

export interface ProductLimitCheck {
  canAddProduct: boolean;
  currentCount: number;
  limit: number | 'unlimited';
  reason?: string;
}

@Injectable()
export class SubscriptionFeatureAccessService {
  private readonly logger = new Logger(SubscriptionFeatureAccessService.name);

  constructor(
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>,
    @InjectModel(SubscriptionPlan.name)
    private planModel: Model<SubscriptionPlanDocument>
  ) {}

  /**
   * Check if vendor has access to a specific feature
   */
  async checkFeatureAccess(vendorId: string, featureName: string): Promise<FeatureAccessResult> {
    const subscription = await this.getActiveSubscription(vendorId);

    if (!subscription) {
      return {
        hasAccess: false,
        reason: 'No active subscription found',
      };
    }

    const plan = await this.planModel.findById(subscription.plan_id);
    if (!plan) {
      return {
        hasAccess: false,
        reason: 'Subscription plan not found',
      };
    }

    const hasFeature = this.checkPlanFeature(plan, featureName);

    return {
      hasAccess: hasFeature,
      reason: hasFeature
        ? undefined
        : `Feature '${featureName}' not available in ${plan.name_en} plan`,
      planName: plan.name_en,
      planType: plan.plan_type,
    };
  }

  /**
   * Check product limit for vendor
   */
  async checkProductLimit(
    vendorId: string,
    currentProductCount?: number
  ): Promise<ProductLimitCheck> {
    const subscription = await this.getActiveSubscription(vendorId);

    if (!subscription) {
      return {
        canAddProduct: false,
        currentCount: currentProductCount || 0,
        limit: 0,
        reason: 'No active subscription found',
      };
    }

    const plan = await this.planModel.findById(subscription.plan_id);
    if (!plan) {
      return {
        canAddProduct: false,
        currentCount: currentProductCount || 0,
        limit: 0,
        reason: 'Subscription plan not found',
      };
    }

    const maxProducts = plan.features.max_products;

    // If unlimited products allowed
    if (maxProducts === 'unlimited') {
      return {
        canAddProduct: true,
        currentCount: currentProductCount || 0,
        limit: 'unlimited',
      };
    }

    // Get current product count if not provided
    let productCount = currentProductCount;
    if (productCount === undefined) {
      productCount = await this.getCurrentProductCount(vendorId);
    }

    const canAdd = productCount < maxProducts;

    return {
      canAddProduct: canAdd,
      currentCount: productCount,
      limit: maxProducts,
      reason: canAdd
        ? undefined
        : `Product limit reached (${maxProducts} products allowed in ${plan.name_en} plan)`,
    };
  }

  /**
   * Enforce feature access - throws exception if access denied
   */
  async enforceFeatureAccess(vendorId: string, featureName: string): Promise<void> {
    const access = await this.checkFeatureAccess(vendorId, featureName);

    if (!access.hasAccess) {
      throw new ForbiddenException(access.reason || `Access denied to feature: ${featureName}`);
    }
  }

  /**
   * Enforce product limit - throws exception if limit exceeded
   */
  async enforceProductLimit(vendorId: string, currentProductCount?: number): Promise<void> {
    const check = await this.checkProductLimit(vendorId, currentProductCount);

    if (!check.canAddProduct) {
      throw new ForbiddenException(check.reason || 'Product limit exceeded');
    }
  }

  /**
   * Get vendor's current subscription plan details
   */
  async getVendorPlanDetails(vendorId: string): Promise<{
    subscription: VendorSubscriptionDocument | null;
    plan: SubscriptionPlanDocument | null;
    features: Record<string, boolean>;
    limits: {
      maxProducts: number | 'unlimited';
    };
  }> {
    const subscription = await this.getActiveSubscription(vendorId);

    if (!subscription) {
      return {
        subscription: null,
        plan: null,
        features: {},
        limits: { maxProducts: 0 },
      };
    }

    const plan = await this.planModel.findById(subscription.plan_id);
    if (!plan) {
      return {
        subscription,
        plan: null,
        features: {},
        limits: { maxProducts: 0 },
      };
    }

    return {
      subscription,
      plan,
      features: this.getPlanFeatures(plan),
      limits: {
        maxProducts: plan.features.max_products,
      },
    };
  }

  /**
   * Get list of available features for vendor's current plan
   */
  async getAvailableFeatures(vendorId: string): Promise<string[]> {
    const { plan } = await this.getVendorPlanDetails(vendorId);

    if (!plan) {
      return [];
    }

    return this.getEnabledFeaturesList(plan);
  }

  /**
   * Check if vendor can upgrade to a specific plan
   */
  async canUpgradeToPlan(
    vendorId: string,
    targetPlanId: string
  ): Promise<{
    canUpgrade: boolean;
    reason?: string;
    currentPlan?: string;
    targetPlan?: string;
  }> {
    const subscription = await this.getActiveSubscription(vendorId);

    if (!subscription) {
      return {
        canUpgrade: false,
        reason: 'No active subscription found',
      };
    }

    const [currentPlan, targetPlan] = await Promise.all([
      this.planModel.findById(subscription.plan_id),
      this.planModel.findById(targetPlanId),
    ]);

    if (!currentPlan || !targetPlan) {
      return {
        canUpgrade: false,
        reason: 'Plan not found',
      };
    }

    // Check if target plan is actually an upgrade
    const isUpgrade = this.isPlanUpgrade(currentPlan, targetPlan);

    return {
      canUpgrade: isUpgrade,
      reason: isUpgrade ? undefined : 'Target plan is not an upgrade from current plan',
      currentPlan: currentPlan.name_en,
      targetPlan: targetPlan.name_en,
    };
  }

  /**
   * Private helper methods
   */
  private async getActiveSubscription(
    vendorId: string
  ): Promise<VendorSubscriptionDocument | null> {
    return this.subscriptionModel
      .findOne({
        vendor_id: vendorId,
        status: { $in: [SubscriptionStatus.TRIALING, SubscriptionStatus.ACTIVE] },
      })
      .exec();
  }

  private checkPlanFeature(plan: SubscriptionPlanDocument, featureName: string): boolean {
    const features = plan.features as any;

    switch (featureName) {
      case 'advanced_analytics':
        return features.analytics === true;
      case 'priority_support':
        return features.priority_support === true;
      case 'custom_branding':
        return features.custom_branding === true;
      case 'api_access':
        return features.api_access === true;
      case 'white_label':
        return features.white_label === true;
      case 'dedicated_manager':
        return features.dedicated_manager === true;
      case 'marketing_tools':
        return features.marketing_tools === true;
      case 'inventory_management':
        return features.inventory_management === true;
      case 'advanced_reporting':
        return features.advanced_reporting === true;
      // Basic features available to all plans
      case 'basic_analytics':
      case 'standard_support':
      case 'mobile_app_access':
      case 'order_management':
      case 'customer_notifications':
        return true;
      default:
        return false;
    }
  }

  private getPlanFeatures(plan: SubscriptionPlanDocument): Record<string, boolean> {
    const features = plan.features as any;

    return {
      // Basic features (available to all)
      basic_analytics: true,
      standard_support: true,
      mobile_app_access: true,
      order_management: true,
      customer_notifications: true,

      // Advanced features (plan-dependent)
      advanced_analytics: features.analytics === true,
      priority_support: features.priority_support === true,
      custom_branding: features.custom_branding === true,
      api_access: features.api_access === true,
      white_label: features.white_label === true,
      dedicated_manager: features.dedicated_manager === true,
      marketing_tools: features.marketing_tools === true,
      inventory_management: features.inventory_management === true,
      advanced_reporting: features.advanced_reporting === true,
    };
  }

  private getEnabledFeaturesList(plan: SubscriptionPlanDocument): string[] {
    const features = this.getPlanFeatures(plan);
    return Object.entries(features)
      .filter(([_, enabled]) => enabled)
      .map(([feature, _]) => feature);
  }

  private isPlanUpgrade(
    currentPlan: SubscriptionPlanDocument,
    targetPlan: SubscriptionPlanDocument
  ): boolean {
    // Simple upgrade logic based on monthly price
    return targetPlan.monthly_price > currentPlan.monthly_price;
  }

  private async getCurrentProductCount(vendorId: string): Promise<number> {
    try {
      // Import mongoose and get existing model or return 0
      const mongoose = await import('mongoose');

      // Check if Product model is already registered
      let ProductModel;
      try {
        ProductModel = mongoose.model('Product');
      } catch (error) {
        // Model not registered, return 0
        this.logger.warn('Product model not available, returning 0');
        return 0;
      }

      return ProductModel.countDocuments({
        vendor_id: vendorId,
        status: { $ne: 'deleted' },
      }).exec();
    } catch (error) {
      this.logger.warn('Could not get product count, returning 0', error);
      return 0;
    }
  }
}
