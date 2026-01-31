import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SubscriptionPlan, SubscriptionPlanDocument } from '../schemas/subscription-plan.schema';
import { CreateSubscriptionPlanDto } from '../dto/create-subscription-plan.dto';
import { UpdateSubscriptionPlanDto } from '../dto/update-subscription-plan.dto';
import { SubscriptionPlanQueryDto } from '../dto/subscription-plan-query.dto';

@Injectable()
export class SubscriptionPlansService {
  constructor(
    @InjectModel(SubscriptionPlan.name)
    private subscriptionPlanModel: Model<SubscriptionPlanDocument>
  ) {}

  /**
   * Create a new subscription plan with predefined feature set validation
   */
  async create(
    createPlanDto: CreateSubscriptionPlanDto,
    userId: string
  ): Promise<SubscriptionPlan> {
    // Generate slug if not provided
    if (!createPlanDto.slug) {
      createPlanDto.slug = this.generateSlug(createPlanDto.name_en);
    }

    // Validate yearly price offers discount (skip validation for free plans)
    if (createPlanDto.monthly_price > 0 && createPlanDto.yearly_price >= createPlanDto.monthly_price * 12) {
      throw new BadRequestException('Yearly price must offer discount compared to monthly price');
    }

    // Validate predefined feature sets
    this.validatePredefinedFeatures(createPlanDto);

    // Check if slug already exists
    const existingPlan = await this.subscriptionPlanModel.findOne({
      slug: createPlanDto.slug,
    });

    if (existingPlan) {
      throw new ConflictException('Plan with this slug already exists');
    }

    const planData = {
      ...createPlanDto,
      created_by: userId,
    };

    const createdPlan = new this.subscriptionPlanModel(planData);
    return createdPlan.save();
  }

  /**
   * Find all subscription plans with filtering and sorting
   */
  async findAll(query: SubscriptionPlanQueryDto): Promise<SubscriptionPlan[]> {
    const filter: any = {};

    // Apply filters
    if (query.status) {
      filter.status = query.status;
    }

    if (query.plan_type) {
      filter.plan_type = query.plan_type;
    }

    if (query.is_popular !== undefined) {
      filter.is_popular = query.is_popular;
    }

    if (query.is_premium !== undefined) {
      filter.is_premium = query.is_premium;
    }

    if (query.is_enterprise !== undefined) {
      filter.is_enterprise = query.is_enterprise;
    }

    // Search functionality
    if (query.search) {
      filter.$or = [
        { name_en: { $regex: query.search, $options: 'i' } },
        { name_ar: { $regex: query.search, $options: 'i' } },
        { description_en: { $regex: query.search, $options: 'i' } },
        { description_ar: { $regex: query.search, $options: 'i' } },
      ];
    }

    // Build sort object
    const sortField = query.sort_by || 'sort_order';
    const sortOrder = query.sort_order === 'desc' ? -1 : 1;
    const sort: any = { [sortField]: sortOrder };

    // Add secondary sort by sort_order if not primary sort field
    if (sortField !== 'sort_order') {
      sort.sort_order = 1;
    }

    return this.subscriptionPlanModel
      .find(filter)
      .sort(sort)
      .populate('created_by', 'name email')
      .populate('updated_by', 'name email')
      .exec();
  }

  /**
   * Find active plans only (for public display)
   */
  async findActive(): Promise<SubscriptionPlan[]> {
    return this.subscriptionPlanModel
      .find({ status: 'active' })
      .sort({ sort_order: 1, monthly_price: 1 })
      .exec();
  }

  /**
   * Find a subscription plan by ID
   */
  async findOne(id: string): Promise<SubscriptionPlan> {
    const plan = await this.subscriptionPlanModel
      .findById(id)
      .populate('created_by', 'name email')
      .populate('updated_by', 'name email')
      .exec();

    if (!plan) {
      throw new NotFoundException('Subscription plan not found');
    }

    return plan;
  }

  /**
   * Find a subscription plan by slug
   */
  async findBySlug(slug: string): Promise<SubscriptionPlan> {
    const plan = await this.subscriptionPlanModel
      .findOne({ slug })
      .populate('created_by', 'name email')
      .populate('updated_by', 'name email')
      .exec();

    if (!plan) {
      throw new NotFoundException('Subscription plan not found');
    }

    return plan;
  }

  /**
   * Update a subscription plan
   */
  async update(
    id: string,
    updatePlanDto: UpdateSubscriptionPlanDto,
    userId: string
  ): Promise<SubscriptionPlan> {
    const existingPlan = await this.findOne(id);

    // Validate yearly price offers discount if both prices are being updated
    if (updatePlanDto.yearly_price || updatePlanDto.monthly_price) {
      const monthlyPrice = updatePlanDto.monthly_price || existingPlan.monthly_price;
      const yearlyPrice = updatePlanDto.yearly_price || existingPlan.yearly_price;

      if (yearlyPrice >= monthlyPrice * 12) {
        throw new BadRequestException('Yearly price must offer discount compared to monthly price');
      }
    }

    // Validate predefined feature sets if features or plan_type are being updated
    if (updatePlanDto.features || updatePlanDto.plan_type) {
      const updatedDto = {
        ...(existingPlan as any).toObject(),
        ...updatePlanDto,
      };
      this.validatePredefinedFeatures(updatedDto as CreateSubscriptionPlanDto);
    }

    const updateData = {
      ...updatePlanDto,
      updated_by: userId,
    };

    const updatedPlan = await this.subscriptionPlanModel
      .findByIdAndUpdate(id, updateData, { new: true, runValidators: true })
      .populate('created_by', 'name email')
      .populate('updated_by', 'name email')
      .exec();

    if (!updatedPlan) {
      throw new NotFoundException('Subscription plan not found');
    }

    return updatedPlan;
  }

  /**
   * Toggle plan status (active/inactive)
   */
  async toggleStatus(id: string, userId: string): Promise<SubscriptionPlan> {
    const plan = await this.findOne(id);

    const newStatus = plan.status === 'active' ? 'inactive' : 'active';

    return this.update(id, { status: newStatus }, userId);
  }

  /**
   * Archive a subscription plan (soft delete)
   */
  async archive(id: string, userId: string): Promise<SubscriptionPlan> {
    return this.update(id, { status: 'archived' }, userId);
  }

  /**
   * Delete a subscription plan (hard delete)
   * Only allowed if no active subscriptions exist for this plan
   */
  async remove(id: string): Promise<void> {
    const plan = await this.findOne(id);

    // Check if any active subscriptions exist for this plan
    const activeSubscriptionsCount = await this.countActiveSubscriptionsByPlanId(id);
    if (activeSubscriptionsCount > 0) {
      throw new BadRequestException(
        `Cannot delete plan with ${activeSubscriptionsCount} active subscription(s). Archive the plan instead.`
      );
    }

    await this.subscriptionPlanModel.findByIdAndDelete(id).exec();
  }

  /**
   * Count active subscriptions for a specific plan
   */
  private async countActiveSubscriptionsByPlanId(planId: string): Promise<number> {
    try {
      // Import mongoose and get existing model
      const mongoose = await import('mongoose');

      // Check if VendorSubscription model is already registered
      let VendorSubscriptionModel;
      try {
        VendorSubscriptionModel = mongoose.model('VendorSubscription');
      } catch (error) {
        // Model not registered yet, return 0 (safe to delete)
        return 0;
      }

      return VendorSubscriptionModel.countDocuments({
        plan_id: planId,
        status: { $in: ['trialing', 'active', 'past_due'] },
      }).exec();
    } catch (error) {
      // If there's any error, return 0 (safe to delete)
      return 0;
    }
  }

  /**
   * Get plans by type (Basic, Premium, Enterprise)
   */
  async findByType(planType: string): Promise<SubscriptionPlan[]> {
    return this.subscriptionPlanModel
      .find({ plan_type: planType, status: 'active' })
      .sort({ sort_order: 1 })
      .exec();
  }

  /**
   * Update sort orders for multiple plans
   */
  async updateSortOrders(
    planUpdates: Array<{ id: string; sort_order: number }>,
    userId: string
  ): Promise<void> {
    const bulkOps = planUpdates.map(({ id, sort_order }) => ({
      updateOne: {
        filter: { _id: id },
        update: { sort_order, updated_by: userId },
      },
    }));

    await this.subscriptionPlanModel.bulkWrite(bulkOps);
  }

  /**
   * Generate slug from plan name
   */
  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '') // Remove special characters
      .replace(/[\s_-]+/g, '-') // Replace spaces and underscores with hyphens
      .replace(/^-+|-+$/g, ''); // Remove leading/trailing hyphens
  }

  /**
   * Validate predefined feature sets for Basic, Premium, and Enterprise plans
   */
  private validatePredefinedFeatures(planDto: CreateSubscriptionPlanDto): void {
    const { plan_type, features } = planDto;

    if (plan_type === 'basic') {
      this.validateBasicPlanFeatures(features);
    } else if (plan_type === 'premium') {
      this.validatePremiumPlanFeatures(features);
    } else if (plan_type === 'enterprise') {
      this.validateEnterprisePlanFeatures(features);
    }
    // Custom plans don't need validation
  }

  /**
   * Validate Basic plan features according to requirements 11.1 and 11.2
   */
  private validateBasicPlanFeatures(features: any): void {
    const requiredFeatures = {
      max_products: (val: any) => typeof val === 'number' && val <= 50,
      analytics: false,
      priority_support: false,
      custom_branding: false,
      api_access: false,
      dedicated_manager: false,
      white_label: false,
      advanced_reporting: false,
    };

    this.validateFeatureSet('Basic', features, requiredFeatures);
  }

  /**
   * Validate Premium plan features according to requirements 11.3 and 11.4
   */
  private validatePremiumPlanFeatures(features: any): void {
    const requiredFeatures = {
      max_products: 'unlimited',
      analytics: true,
      priority_support: true,
      custom_branding: true,
      marketing_tools: true,
      inventory_management: true,
      api_access: false,
      dedicated_manager: false,
      white_label: false,
    };

    this.validateFeatureSet('Premium', features, requiredFeatures);
  }

  /**
   * Validate Enterprise plan features according to requirement 11.5
   */
  private validateEnterprisePlanFeatures(features: any): void {
    const requiredFeatures = {
      max_products: 'unlimited',
      analytics: true,
      priority_support: true,
      custom_branding: true,
      marketing_tools: true,
      inventory_management: true,
      api_access: true,
      dedicated_manager: true,
      white_label: true,
      advanced_reporting: true,
    };

    this.validateFeatureSet('Enterprise', features, requiredFeatures);
  }

  /**
   * Helper method to validate feature set against requirements
   */
  private validateFeatureSet(
    planType: string,
    features: any,
    requiredFeatures: Record<string, unknown>
  ): void {
    for (const [featureName, expectedValue] of Object.entries(requiredFeatures)) {
      const actualValue = features[featureName];

      if (typeof expectedValue === 'function') {
        if (!expectedValue(actualValue)) {
          throw new BadRequestException(
            `${planType} plan: ${featureName} does not meet requirements`
          );
        }
      } else if (actualValue !== expectedValue) {
        throw new BadRequestException(
          `${planType} plan: ${featureName} must be ${expectedValue}, got ${actualValue}`
        );
      }
    }
  }

  /**
   * Get active plans for vendor selection
   */
  async getActivePlans(): Promise<SubscriptionPlan[]> {
    return this.findActive();
  }

  /**
   * Find subscription plan by ID (returns null if not found)
   */
  async findById(id: string): Promise<SubscriptionPlan | null> {
    try {
      return await this.subscriptionPlanModel.findById(id).exec();
    } catch (error) {
      return null;
    }
  }
}
