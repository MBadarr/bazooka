import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SubscriptionPlan, SubscriptionPlanDocument } from '../schemas/subscription-plan.schema';

@Injectable()
export class SubscriptionPlansSeedService {
  private readonly logger = new Logger(SubscriptionPlansSeedService.name);

  constructor(
    @InjectModel(SubscriptionPlan.name)
    private subscriptionPlanModel: Model<SubscriptionPlanDocument>
  ) {}

  async seedDefaultPlans(adminUserId: string): Promise<void> {
    this.logger.log('Starting subscription plans seeding...');

    const existingPlans = await this.subscriptionPlanModel.countDocuments();
    if (existingPlans > 0) {
      this.logger.log('Subscription plans already exist, skipping seed');
      return;
    }

    const defaultPlans = [
      {
        name_en: 'Basic Plan',
        name_ar: 'الخطة الأساسية',
        description_en:
          'Perfect for small businesses getting started with up to 50 products and essential features.',
        description_ar: 'مثالية للشركات الصغيرة التي تبدأ بما يصل إلى 50 منتجًا والميزات الأساسية.',
        slug: 'basic-plan',
        monthly_price: 29.99,
        yearly_price: 299.99, // 2 months free
        currency: 'KWD',
        trial_period_days: 14,
        features: {
          max_products: 50,
          analytics: false, // Basic analytics only
          priority_support: false,
          custom_branding: false,
          api_access: false,
          dedicated_manager: false,
          white_label: false,
          advanced_reporting: false,
          marketing_tools: false,
          inventory_management: false,
        },
        status: 'active',
        plan_type: 'basic',
        is_premium: false,
        is_popular: false,
        is_enterprise: false,
        color: '#28a745',
        icon: 'basic',
        sort_order: 1,
        created_by: adminUserId,
      },
      {
        name_en: 'Premium Plan',
        name_ar: 'الخطة المميزة',
        description_en:
          'Ideal for growing businesses with unlimited products, advanced analytics, and marketing tools.',
        description_ar:
          'مثالية للشركات النامية مع منتجات غير محدودة وتحليلات متقدمة وأدوات تسويقية.',
        slug: 'premium-plan',
        monthly_price: 79.99,
        yearly_price: 799.99, // 2 months free
        currency: 'KWD',
        trial_period_days: 14,
        features: {
          max_products: 'unlimited',
          analytics: true, // Advanced analytics
          priority_support: true,
          custom_branding: true,
          api_access: false,
          dedicated_manager: false,
          white_label: false,
          advanced_reporting: false,
          marketing_tools: true,
          inventory_management: true,
        },
        status: 'active',
        plan_type: 'premium',
        is_premium: true,
        is_popular: true, // Mark as popular
        is_enterprise: false,
        color: '#007bff',
        icon: 'premium',
        sort_order: 2,
        created_by: adminUserId,
      },
      {
        name_en: 'Enterprise Plan',
        name_ar: 'خطة المؤسسات',
        description_en:
          'Complete solution for large businesses with all features, API access, and dedicated support.',
        description_ar: 'حل شامل للشركات الكبيرة مع جميع الميزات والوصول إلى API والدعم المخصص.',
        slug: 'enterprise-plan',
        monthly_price: 199.99,
        yearly_price: 1999.99, // 2 months free
        currency: 'KWD',
        trial_period_days: 30, // Longer trial for enterprise
        features: {
          max_products: 'unlimited',
          analytics: true, // Advanced analytics
          priority_support: true,
          custom_branding: true,
          api_access: true,
          dedicated_manager: true,
          white_label: true,
          advanced_reporting: true,
          marketing_tools: true,
          inventory_management: true,
        },
        status: 'active',
        plan_type: 'enterprise',
        is_premium: true,
        is_popular: false,
        is_enterprise: true,
        color: '#6f42c1',
        icon: 'enterprise',
        sort_order: 3,
        created_by: adminUserId,
      },
    ];

    try {
      const createdPlans = await this.subscriptionPlanModel.insertMany(defaultPlans);
      this.logger.log(`Successfully created ${createdPlans.length} subscription plans`);

      // Log the created plans for reference
      createdPlans.forEach((plan) => {
        this.logger.log(
          `Created plan: ${plan.name_en} (${plan.slug}) - ${plan.monthly_price} KWD/month`
        );
      });
    } catch (error) {
      this.logger.error('Failed to seed subscription plans:', error);
      throw error;
    }
  }

  async updatePlanFeatures(): Promise<void> {
    this.logger.log('Updating subscription plan features to match requirements...');

    const updates = [
      {
        slug: 'basic-plan',
        features: {
          max_products: 50,
          analytics: false, // Basic analytics available, advanced analytics false
          priority_support: false,
          custom_branding: false,
          api_access: false,
          dedicated_manager: false,
          white_label: false,
          advanced_reporting: false,
          marketing_tools: false,
          inventory_management: false,
        },
      },
      {
        slug: 'premium-plan',
        features: {
          max_products: 'unlimited',
          analytics: true, // Advanced analytics
          priority_support: true,
          custom_branding: true,
          api_access: false,
          dedicated_manager: false,
          white_label: false,
          advanced_reporting: false,
          marketing_tools: true,
          inventory_management: true,
        },
      },
      {
        slug: 'enterprise-plan',
        features: {
          max_products: 'unlimited',
          analytics: true, // Advanced analytics
          priority_support: true,
          custom_branding: true,
          api_access: true,
          dedicated_manager: true,
          white_label: true,
          advanced_reporting: true,
          marketing_tools: true,
          inventory_management: true,
        },
      },
    ];

    for (const update of updates) {
      try {
        const result = await this.subscriptionPlanModel.updateOne(
          { slug: update.slug },
          { $set: { features: update.features } }
        );

        if (result.matchedCount > 0) {
          this.logger.log(`Updated features for plan: ${update.slug}`);
        } else {
          this.logger.warn(`Plan not found: ${update.slug}`);
        }
      } catch (error) {
        this.logger.error(`Failed to update plan ${update.slug}:`, error);
      }
    }
  }

  async getFeatureMatrix(): Promise<any> {
    const plans = await this.subscriptionPlanModel
      .find({ status: 'active' })
      .sort({ sort_order: 1 });

    const featureMatrix = {
      basic: {
        name: 'Basic Plan',
        features: [
          { name: 'Up to 50 products', included: true },
          { name: 'Basic analytics', included: true },
          { name: 'Standard support', included: true },
          { name: 'Mobile app access', included: true },
          { name: 'Order management', included: true },
          { name: 'Customer notifications', included: true },
          { name: 'Advanced analytics', included: false },
          { name: 'Priority support', included: false },
          { name: 'Custom branding', included: false },
          { name: 'API access', included: false },
          { name: 'White label solution', included: false },
          { name: 'Dedicated manager', included: false },
        ],
      },
      premium: {
        name: 'Premium Plan',
        features: [
          { name: 'Unlimited products', included: true },
          { name: 'Advanced analytics', included: true },
          { name: 'Priority support', included: true },
          { name: 'Mobile app access', included: true },
          { name: 'Order management', included: true },
          { name: 'Customer notifications', included: true },
          { name: 'Custom branding', included: true },
          { name: 'Marketing tools', included: true },
          { name: 'Inventory management', included: true },
          { name: 'API access', included: false },
          { name: 'White label solution', included: false },
          { name: 'Dedicated manager', included: false },
        ],
      },
      enterprise: {
        name: 'Enterprise Plan',
        features: [
          { name: 'Unlimited products', included: true },
          { name: 'Advanced analytics', included: true },
          { name: 'Priority support', included: true },
          { name: 'Mobile app access', included: true },
          { name: 'Order management', included: true },
          { name: 'Customer notifications', included: true },
          { name: 'Custom branding', included: true },
          { name: 'Marketing tools', included: true },
          { name: 'Inventory management', included: true },
          { name: 'API access', included: true },
          { name: 'White label solution', included: true },
          { name: 'Dedicated manager', included: true },
        ],
      },
    };

    return featureMatrix;
  }
}
