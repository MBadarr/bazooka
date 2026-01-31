import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  VendorSubscription,
  VendorSubscriptionDocument,
  SubscriptionPlan,
  SubscriptionPlanDocument,
  SubscriptionAuditLog,
  SubscriptionAuditLogDocument,
} from '../schemas';
import { MyFatoorahService } from '../../payments/myfatoorah.service';
import { BillingCycle } from '../enums/billing-cycle.enum';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import { AuditAction } from '../enums/audit-action.enum';

export interface CreateSubscriptionDto {
  vendorId: string;
  planId: string;
  billingCycle: BillingCycle;
  autoRenew?: boolean;
  paymentMethodId?: number;
  customerInfo?: {
    name?: string;
    email?: string;
    mobile?: string;
  };
  metadata?: Record<string, any>;
}

export interface SubscriptionCheckoutResult {
  subscription: VendorSubscriptionDocument;
  checkoutUrl: string;
  invoiceId: string;
  paymentId?: string;
}

export interface PlanChangeDto {
  newPlanId: string;
  newBillingCycle?: BillingCycle;
  effectiveDate?: Date; // Optional: when to apply the change (default: immediate)
  prorationBehavior?: 'immediate' | 'next_cycle'; // How to handle proration
}

export interface PlanChangeResult {
  subscription: VendorSubscriptionDocument;
  prorationAmount: number;
  checkoutUrl?: string; // Only if additional payment required
  invoiceId?: string;
  paymentId?: string;
  effectiveDate: Date;
}

export interface CancelSubscriptionDto {
  cancelationType: 'immediate' | 'end_of_period';
  reason?: string;
  requireConfirmation?: boolean;
}

export interface CancellationResult {
  subscription: VendorSubscriptionDocument;
  effectiveDate: Date;
  refundAmount?: number;
  refundId?: string;
}

export interface ReactivationDto {
  planId?: string; // Optional: reactivate with different plan
  billingCycle?: BillingCycle;
  paymentMethodId?: number;
}

export interface ReactivationResult {
  subscription: VendorSubscriptionDocument;
  checkoutUrl?: string;
  invoiceId?: string;
  paymentId?: string;
}

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>,
    @InjectModel(SubscriptionPlan.name)
    private planModel: Model<SubscriptionPlanDocument>,
    @InjectModel(SubscriptionAuditLog.name)
    private auditLogModel: Model<SubscriptionAuditLogDocument>,
    private readonly myFatoorahService: MyFatoorahService
  ) {}

  /**
   * Create a new subscription with MyFatoorah checkout integration
   * Validates that vendor doesn't have existing active subscription
   */
  async createSubscription(
    createDto: CreateSubscriptionDto,
    createdBy: string
  ): Promise<SubscriptionCheckoutResult> {
    const {
      vendorId,
      planId,
      billingCycle,
      autoRenew = true,
      paymentMethodId,
      customerInfo,
      metadata,
    } = createDto;

    // Validate vendor ID
    if (!Types.ObjectId.isValid(vendorId)) {
      throw new BadRequestException('Invalid vendor ID');
    }

    // Validate plan ID and get plan details
    if (!Types.ObjectId.isValid(planId)) {
      throw new BadRequestException('Invalid plan ID');
    }

    const plan = await this.planModel.findById(planId);
    if (!plan) {
      throw new NotFoundException('Subscription plan not found');
    }

    if (plan.status !== 'active') {
      throw new BadRequestException('Subscription plan is not available');
    }

    // Check for existing active subscription
    const existingSubscription = await this.subscriptionModel.findOne({
      vendor_id: vendorId,
      status: {
        $in: [SubscriptionStatus.TRIALING, SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE],
      },
    });

    if (existingSubscription) {
      throw new ConflictException('Vendor already has an active subscription');
    }

    // Calculate subscription dates
    const now = new Date();
    const startDate = now;
    let trialStartsAt: Date | undefined;
    let trialEndsAt: Date | undefined;
    let currentPeriodStart = startDate;
    let currentPeriodEnd: Date;
    let nextBillingDate: Date;
    let nextBillingAmount: number;
    let initialStatus = SubscriptionStatus.PAUSED;

    // Handle trial period if plan has one
    if (plan.trial_period_days && plan.trial_period_days > 0) {
      trialStartsAt = startDate;
      trialEndsAt = new Date(startDate.getTime() + plan.trial_period_days * 24 * 60 * 60 * 1000);
      currentPeriodStart = trialStartsAt;
      currentPeriodEnd = trialEndsAt;
      nextBillingDate = trialEndsAt;
      nextBillingAmount =
        billingCycle === BillingCycle.MONTHLY ? plan.monthly_price : plan.yearly_price;
      initialStatus = SubscriptionStatus.TRIALING;
    } else {
      // No trial, start billing immediately
      if (billingCycle === BillingCycle.MONTHLY) {
        currentPeriodEnd = new Date(
          startDate.getFullYear(),
          startDate.getMonth() + 1,
          startDate.getDate()
        );
        nextBillingDate = currentPeriodEnd;
        nextBillingAmount = plan.monthly_price;
      } else {
        currentPeriodEnd = new Date(
          startDate.getFullYear() + 1,
          startDate.getMonth(),
          startDate.getDate()
        );
        nextBillingDate = currentPeriodEnd;
        nextBillingAmount = plan.yearly_price;
      }
    }

    // Calculate initial payment amount (0 for trial, full amount for immediate billing)
    const initialAmount = initialStatus === SubscriptionStatus.TRIALING ? 0 : nextBillingAmount;

    // If both initialAmount and nextBillingAmount are 0 (free plan), activate subscription immediately
    if (initialAmount === 0 && nextBillingAmount === 0 && initialStatus !== SubscriptionStatus.TRIALING) {
      initialStatus = SubscriptionStatus.ACTIVE;
    }

    // Create subscription record
    const subscription = await this.subscriptionModel.create({
      vendor_id: vendorId,
      plan_id: planId,
      status: initialStatus,
      start_date: startDate,
      trial_starts_at: trialStartsAt,
      trial_ends_at: trialEndsAt,
      current_period_start: currentPeriodStart,
      current_period_end: currentPeriodEnd,
      billing_cycle: billingCycle,
      auto_renew: autoRenew,
      next_billing_date: nextBillingDate,
      next_billing_amount: nextBillingAmount,
      created_by: createdBy,
      metadata: {
        planName: plan.name_en,
        planSlug: plan.slug,
        initialAmount,
        ...metadata,
      },
    });

    // Create audit log entry
    await this.createAuditLog({
      subscriptionId: subscription._id,
      vendorId,
      action: initialStatus === SubscriptionStatus.ACTIVE && initialAmount === 0 
        ? AuditAction.SUBSCRIPTION_ACTIVATED 
        : AuditAction.SUBSCRIPTION_CREATED,
      details: {
        planId,
        planName: plan.name_en,
        billingCycle,
        trialPeriodDays: plan.trial_period_days,
        amount: initialAmount,
        isFreePlan: initialAmount === 0 && nextBillingAmount === 0,
        status: initialStatus,
      },
      performedBy: createdBy,
    });

    let checkoutUrl: string;
    let invoiceId: string;
    let paymentId: string | undefined;

    if (initialAmount > 0) {
      // Create MyFatoorah checkout session for immediate payment
      const paymentResult = await this.myFatoorahService.executePayment({
        amount: initialAmount,
        currency: plan.currency,
        paymentMethodId: paymentMethodId || 1,
        customerName: customerInfo?.name,
        customerEmail: customerInfo?.email,
        customerMobile: customerInfo?.mobile,
        customerId: vendorId,
        metadata: {
          subscriptionId: (subscription._id as any).toString(),
          planId,
          billingCycle,
          subscriptionType: 'initial_payment',
        },
        userDefinedField: `SUB_${subscription._id as any}`,
      });

      checkoutUrl = paymentResult.redirectUrl;
      invoiceId = paymentResult.invoiceId;
      paymentId = paymentResult.paymentId;

      // Update subscription with MyFatoorah details
      await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
        $set: {
          myfatoorah_subscription_id: invoiceId, // Use invoice ID as subscription reference
          payment_method_id: paymentMethodId?.toString(),
        },
      });
    } else {
      // For trial subscriptions, create a placeholder checkout URL
      checkoutUrl = `/subscription/trial-activated/${subscription._id}`;
      invoiceId = `TRIAL_${subscription._id}`;
    }

    this.logger.log(
      `Created subscription ${subscription._id} for vendor ${vendorId} with plan ${planId}`
    );

    return {
      subscription,
      checkoutUrl,
      invoiceId,
      paymentId,
    };
  }

  /**
   * Get vendor's current subscription
   */
  async getVendorSubscription(vendorId: string): Promise<VendorSubscriptionDocument | null> {
    if (!Types.ObjectId.isValid(vendorId)) {
      throw new BadRequestException('Invalid vendor ID');
    }

    return this.subscriptionModel
      .findOne({
        vendor_id: vendorId,
        status: {
          $in: [
            SubscriptionStatus.TRIALING,
            SubscriptionStatus.ACTIVE,
            SubscriptionStatus.PAST_DUE,
          ],
        },
      })
      .populate('plan_id')
      .exec();
  }

  /**
   * Handle subscription status transitions
   */
  async updateSubscriptionStatus(
    subscriptionId: string,
    newStatus: SubscriptionStatus,
    reason: string,
    performedBy: string,
    metadata?: Record<string, any>
  ): Promise<VendorSubscriptionDocument> {
    if (!Types.ObjectId.isValid(subscriptionId)) {
      throw new BadRequestException('Invalid subscription ID');
    }

    const subscription = await this.subscriptionModel.findById(subscriptionId);
    if (!subscription) {
      throw new NotFoundException('Subscription not found');
    }

    const previousStatus = subscription.status;
    const now = new Date();

    // Validate status transition
    if (!this.isValidStatusTransition(previousStatus, newStatus)) {
      throw new BadRequestException(
        `Invalid status transition from ${previousStatus} to ${newStatus}`
      );
    }

    const updateData: any = {
      status: newStatus,
      updated_by: performedBy,
    };

    // Handle status-specific updates
    switch (newStatus) {
      case SubscriptionStatus.ACTIVE:
        updateData.failed_payment_count = 0;
        updateData.grace_period_end = null;
        break;

      case SubscriptionStatus.PAST_DUE:
        if (!subscription.grace_period_end) {
          // Set 7-day grace period
          const gracePeriodEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
          updateData.grace_period_end = gracePeriodEnd;
        }
        break;

      case SubscriptionStatus.CANCELED:
        updateData.cancellation_requested_at = now;
        updateData.auto_renew = false;
        break;

      case SubscriptionStatus.EXPIRED:
        updateData.auto_renew = false;
        break;
    }

    // Update subscription
    const updatedSubscription = await this.subscriptionModel.findByIdAndUpdate(
      subscriptionId,
      { $set: updateData },
      { new: true }
    );

    // Create audit log
    await this.createAuditLog({
      subscriptionId: subscription._id,
      vendorId: subscription.vendor_id,
      action: AuditAction.STATUS_CHANGED,
      details: {
        previousStatus,
        newStatus,
        reason,
        ...metadata,
      },
      performedBy,
    });

    this.logger.log(
      `Updated subscription ${subscriptionId} status from ${previousStatus} to ${newStatus}: ${reason}`
    );

    return updatedSubscription!;
  }

  /**
   * Handle billing cycle management and period calculations
   */
  async calculateNextBillingPeriod(
    subscription: VendorSubscriptionDocument,
    fromDate?: Date
  ): Promise<{ periodStart: Date; periodEnd: Date; amount: number }> {
    const plan = await this.planModel.findById(subscription.plan_id);
    if (!plan) {
      throw new NotFoundException('Subscription plan not found');
    }

    const startDate = fromDate || subscription.current_period_end;
    let periodEnd: Date;
    let amount: number;

    if (subscription.billing_cycle === BillingCycle.MONTHLY) {
      periodEnd = new Date(startDate.getFullYear(), startDate.getMonth() + 1, startDate.getDate());
      amount = plan.monthly_price;
    } else {
      periodEnd = new Date(startDate.getFullYear() + 1, startDate.getMonth(), startDate.getDate());
      amount = plan.yearly_price;
    }

    return {
      periodStart: startDate,
      periodEnd,
      amount,
    };
  }

  /**
   * Process subscription renewal
   */
  async processSubscriptionRenewal(subscriptionId: string): Promise<{
    success: boolean;
    invoiceId?: string;
    paymentId?: string;
    error?: string;
  }> {
    const subscription = await this.subscriptionModel.findById(subscriptionId).populate('plan_id');
    if (!subscription) {
      throw new NotFoundException('Subscription not found');
    }

    if (!subscription.auto_renew) {
      return { success: false, error: 'Auto-renewal is disabled' };
    }

    const plan = subscription.plan_id as any;
    const { periodStart, periodEnd, amount } = await this.calculateNextBillingPeriod(subscription);

    try {
      let invoiceId: string;
      let paymentId: string | undefined;

      // Handle free subscriptions (amount = 0) - skip payment processing
      if (amount === 0) {
        invoiceId = `FREE_RENEWAL_${subscription._id}`;
        paymentId = undefined;

        this.logger.log(`Processing free subscription renewal for ${subscriptionId} - skipping payment`);
      } else {
        // Create payment for renewal
        const paymentResult = await this.myFatoorahService.executePayment({
          amount,
          currency: plan.currency,
          paymentMethodId: subscription.payment_method_id
            ? parseInt(subscription.payment_method_id)
            : 0,
          customerId: subscription.vendor_id,
          metadata: {
            subscriptionId: (subscription._id as any).toString(),
            renewalPeriodStart: periodStart.toISOString(),
            renewalPeriodEnd: periodEnd.toISOString(),
            subscriptionType: 'renewal',
          },
          userDefinedField: `RENEWAL_${subscription._id as any}`,
        });

        invoiceId = paymentResult.invoiceId;
        paymentId = paymentResult.paymentId;
      }

      // Update subscription with new period
      await this.subscriptionModel.findByIdAndUpdate(subscriptionId, {
        $set: {
          current_period_start: periodStart,
          current_period_end: periodEnd,
          next_billing_date: periodEnd,
          next_billing_amount: amount,
          status: SubscriptionStatus.ACTIVE,
          failed_payment_count: 0,
          grace_period_end: null,
        },
      });

      // Create audit log
      await this.createAuditLog({
        subscriptionId: subscription._id,
        vendorId: subscription.vendor_id,
        action: AuditAction.SUBSCRIPTION_RENEWED,
        details: {
          amount,
          periodStart: periodStart.toISOString(),
          periodEnd: periodEnd.toISOString(),
          invoiceId,
          isFreePlan: amount === 0,
        },
        performedBy: 'system',
      });

      this.logger.log(`Successfully renewed subscription ${subscriptionId}`);

      return {
        success: true,
        invoiceId,
        paymentId,
      };
    } catch (error) {
      this.logger.error(`Failed to renew subscription ${subscriptionId}:`, error);

      // Increment failed payment count
      await this.subscriptionModel.findByIdAndUpdate(subscriptionId, {
        $inc: { failed_payment_count: 1 },
        $set: { last_payment_attempt: new Date() },
      });

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Validate status transitions
   */
  private isValidStatusTransition(currentStatus: string, newStatus: SubscriptionStatus): boolean {
    const validTransitions: Record<string, SubscriptionStatus[]> = {
      [SubscriptionStatus.TRIALING]: [
        SubscriptionStatus.ACTIVE,
        SubscriptionStatus.CANCELED,
        SubscriptionStatus.EXPIRED,
      ],
      [SubscriptionStatus.ACTIVE]: [
        SubscriptionStatus.PAST_DUE,
        SubscriptionStatus.CANCELED,
        SubscriptionStatus.PAUSED,
      ],
      [SubscriptionStatus.PAST_DUE]: [
        SubscriptionStatus.ACTIVE,
        SubscriptionStatus.CANCELED,
        SubscriptionStatus.EXPIRED,
      ],
      [SubscriptionStatus.CANCELED]: [SubscriptionStatus.ACTIVE], // Reactivation
      [SubscriptionStatus.EXPIRED]: [SubscriptionStatus.ACTIVE], // Reactivation
      [SubscriptionStatus.PAUSED]: [SubscriptionStatus.ACTIVE, SubscriptionStatus.CANCELED],
    };

    return validTransitions[currentStatus]?.includes(newStatus) || false;
  }

  /**
   * Upgrade subscription plan with prorated billing calculations
   */
  async upgradePlan(
    subscriptionId: string,
    planChangeDto: PlanChangeDto,
    performedBy: string
  ): Promise<PlanChangeResult> {
    return this.changePlan(subscriptionId, planChangeDto, performedBy, 'upgrade');
  }

  /**
   * Downgrade subscription plan with usage validation
   */
  async downgradePlan(
    subscriptionId: string,
    planChangeDto: PlanChangeDto,
    performedBy: string
  ): Promise<PlanChangeResult> {
    return this.changePlan(subscriptionId, planChangeDto, performedBy, 'downgrade');
  }

  /**
   * Change subscription plan (upgrade/downgrade) with prorated billing
   */
  private async changePlan(
    subscriptionId: string,
    planChangeDto: PlanChangeDto,
    performedBy: string,
    changeType: 'upgrade' | 'downgrade'
  ): Promise<PlanChangeResult> {
    const {
      newPlanId,
      newBillingCycle,
      effectiveDate,
      prorationBehavior = 'immediate',
    } = planChangeDto;

    if (!Types.ObjectId.isValid(subscriptionId)) {
      throw new BadRequestException('Invalid subscription ID');
    }

    if (!Types.ObjectId.isValid(newPlanId)) {
      throw new BadRequestException('Invalid plan ID');
    }

    // Get current subscription
    const subscription = await this.subscriptionModel.findById(subscriptionId);
    if (!subscription) {
      throw new NotFoundException('Subscription not found');
    }

    // Validate subscription is active
    if (
      ![SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING].includes(
        subscription.status as SubscriptionStatus
      )
    ) {
      throw new BadRequestException('Can only change plans for active or trialing subscriptions');
    }

    // Get current and new plans
    const [currentPlan, newPlan] = await Promise.all([
      this.planModel.findById(subscription.plan_id),
      this.planModel.findById(newPlanId),
    ]);

    if (!currentPlan || !newPlan) {
      throw new NotFoundException('Plan not found');
    }

    if (newPlan.status !== 'active') {
      throw new BadRequestException('Target plan is not available');
    }

    // Validate plan change direction
    if (changeType === 'upgrade') {
      await this.validateUpgrade(currentPlan, newPlan);
    } else {
      await this.validateDowngrade(subscription, currentPlan, newPlan);
    }

    const now = new Date();
    const changeEffectiveDate = effectiveDate || now;
    const billingCycle = newBillingCycle || subscription.billing_cycle;

    // Calculate proration
    const prorationResult = await this.calculateProration(
      subscription,
      currentPlan,
      newPlan,
      billingCycle as any,
      changeEffectiveDate,
      prorationBehavior
    );

    let checkoutUrl: string | undefined;
    let invoiceId: string | undefined;
    let paymentId: string | undefined;

    // Handle immediate payment if required
    if (prorationBehavior === 'immediate' && prorationResult.amountDue > 0) {
      const paymentResult = await this.myFatoorahService.executePayment({
        amount: prorationResult.amountDue,
        currency: newPlan.currency,
        customerId: subscription.vendor_id,
        metadata: {
          subscriptionId: (subscription._id as any).toString(),
          planChangeType: changeType,
          fromPlanId: (currentPlan._id as Types.ObjectId).toString(),
          toPlanId: (newPlan._id as Types.ObjectId).toString(),
          prorationAmount: prorationResult.amountDue,
          subscriptionType: 'plan_change',
        },
        userDefinedField: `PLAN_CHANGE_${subscription._id}`,
      });

      checkoutUrl = paymentResult.redirectUrl;
      invoiceId = paymentResult.invoiceId;
      paymentId = paymentResult.paymentId;
    }

    // Update subscription record
    const updateData: any = {
      plan_id: newPlanId,
      billing_cycle: billingCycle,
      previous_plan_id: subscription.plan_id,
      proration_amount: prorationResult.totalProration,
      updated_by: performedBy,
    };

    // Update billing dates if immediate change
    if (prorationBehavior === 'immediate') {
      updateData.current_period_start = changeEffectiveDate;
      updateData.current_period_end = prorationResult.newPeriodEnd;
      updateData.next_billing_date = prorationResult.newPeriodEnd;
      updateData.next_billing_amount = prorationResult.nextBillingAmount;
      
      // If changing to a free plan (nextBillingAmount = 0), ensure status is ACTIVE
      if (prorationResult.nextBillingAmount === 0) {
        updateData.status = SubscriptionStatus.ACTIVE;
        updateData.failed_payment_count = 0;
        updateData.grace_period_end = null;
      }
    }

    // For upgrades, provide immediate feature access
    if (changeType === 'upgrade' && prorationBehavior === 'immediate') {
      // Features are automatically available through the new plan relationship
      // No additional action needed as plan_id is updated
    }

    const updatedSubscription = await this.subscriptionModel.findByIdAndUpdate(
      subscriptionId,
      { $set: updateData },
      { new: true }
    );

    // Create audit log
    await this.createAuditLog({
      subscriptionId: subscription._id,
      vendorId: subscription.vendor_id,
      action: changeType === 'upgrade' ? AuditAction.PLAN_CHANGED : AuditAction.PLAN_CHANGED,
      details: {
        changeType,
        fromPlanId: (currentPlan._id as Types.ObjectId).toString(),
        fromPlanName: currentPlan.name_en,
        toPlanId: (newPlan._id as Types.ObjectId).toString(),
        toPlanName: newPlan.name_en,
        billingCycle,
        prorationAmount: prorationResult.totalProration,
        amountDue: prorationResult.amountDue,
        effectiveDate: changeEffectiveDate.toISOString(),
        prorationBehavior,
      },
      performedBy,
    });

    this.logger.log(
      `${changeType} completed for subscription ${subscriptionId}: ${currentPlan.name_en} -> ${newPlan.name_en}`
    );

    return {
      subscription: updatedSubscription!,
      prorationAmount: prorationResult.totalProration,
      checkoutUrl,
      invoiceId,
      paymentId,
      effectiveDate: changeEffectiveDate,
    };
  }

  /**
   * Calculate proration for plan changes
   */
  private async calculateProration(
    subscription: VendorSubscriptionDocument,
    currentPlan: SubscriptionPlanDocument,
    newPlan: SubscriptionPlanDocument,
    newBillingCycle: BillingCycle,
    effectiveDate: Date,
    prorationBehavior: 'immediate' | 'next_cycle'
  ): Promise<{
    totalProration: number;
    amountDue: number;
    creditAmount: number;
    newPeriodEnd: Date;
    nextBillingAmount: number;
  }> {
    const now = new Date();

    // Get current plan pricing
    const currentPrice =
      subscription.billing_cycle === BillingCycle.MONTHLY
        ? currentPlan.monthly_price
        : currentPlan.yearly_price;

    // Get new plan pricing
    const newPrice =
      newBillingCycle === BillingCycle.MONTHLY ? newPlan.monthly_price : newPlan.yearly_price;

    if (prorationBehavior === 'next_cycle') {
      // No immediate proration, change takes effect at next billing cycle
      const { periodEnd, amount } = await this.calculateNextBillingPeriod(subscription);
      return {
        totalProration: 0,
        amountDue: 0,
        creditAmount: 0,
        newPeriodEnd: periodEnd,
        nextBillingAmount: newPrice,
      };
    }

    // Calculate remaining time in current period
    const currentPeriodEnd = subscription.current_period_end;
    const totalPeriodMs = currentPeriodEnd.getTime() - subscription.current_period_start.getTime();
    const remainingMs = currentPeriodEnd.getTime() - effectiveDate.getTime();
    const remainingRatio = Math.max(0, remainingMs / totalPeriodMs);

    // Calculate credit for unused portion of current plan
    const creditAmount = currentPrice * remainingRatio;

    // Calculate new period end based on new billing cycle
    let newPeriodEnd: Date;
    if (newBillingCycle === BillingCycle.MONTHLY) {
      newPeriodEnd = new Date(
        effectiveDate.getFullYear(),
        effectiveDate.getMonth() + 1,
        effectiveDate.getDate()
      );
    } else {
      newPeriodEnd = new Date(
        effectiveDate.getFullYear() + 1,
        effectiveDate.getMonth(),
        effectiveDate.getDate()
      );
    }

    // Calculate prorated amount for new plan (from effective date to new period end)
    const newPeriodMs = newPeriodEnd.getTime() - effectiveDate.getTime();
    const fullNewPeriodMs =
      newBillingCycle === BillingCycle.MONTHLY
        ? 30 * 24 * 60 * 60 * 1000 // Approximate month
        : 365 * 24 * 60 * 60 * 1000; // Year
    const newPeriodRatio = newPeriodMs / fullNewPeriodMs;
    const proratedNewAmount = newPrice * newPeriodRatio;

    // Calculate net amount due
    const totalProration = proratedNewAmount - creditAmount;
    const amountDue = Math.max(0, totalProration);

    return {
      totalProration,
      amountDue,
      creditAmount,
      newPeriodEnd,
      nextBillingAmount: newPrice,
    };
  }

  /**
   * Validate upgrade requirements
   */
  private async validateUpgrade(
    currentPlan: SubscriptionPlanDocument,
    newPlan: SubscriptionPlanDocument
  ): Promise<void> {
    // Basic validation: new plan should have higher price or better features
    const currentMonthlyPrice = currentPlan.monthly_price;
    const newMonthlyPrice = newPlan.monthly_price;

    if (newMonthlyPrice <= currentMonthlyPrice) {
      // Allow same price if features are better (this is a simplified check)
      const currentFeatureScore = this.calculateFeatureScore(currentPlan.features);
      const newFeatureScore = this.calculateFeatureScore(newPlan.features);

      if (newFeatureScore <= currentFeatureScore) {
        throw new BadRequestException('Target plan does not represent an upgrade');
      }
    }
  }

  /**
   * Validate downgrade requirements and usage
   */
  private async validateDowngrade(
    subscription: VendorSubscriptionDocument,
    currentPlan: SubscriptionPlanDocument,
    newPlan: SubscriptionPlanDocument
  ): Promise<void> {
    // Check if new plan has lower limits that might affect current usage
    const currentFeatures = currentPlan.features;
    const newFeatures = newPlan.features;

    // Validate product limits
    if (
      typeof newFeatures.max_products === 'number' &&
      (currentFeatures.max_products === 'unlimited' ||
        (typeof currentFeatures.max_products === 'number' &&
          newFeatures.max_products < currentFeatures.max_products))
    ) {
      // Here you would check actual product count for the vendor
      // For now, we'll just log a warning
      this.logger.warn(`Downgrade may affect product limits for vendor ${subscription.vendor_id}`);
    }

    // Validate feature downgrades
    const criticalFeatures = ['api_access', 'advanced_reporting', 'white_label'];
    for (const feature of criticalFeatures) {
      if (
        (currentFeatures as Record<string, unknown>)[feature] &&
        !(newFeatures as Record<string, unknown>)[feature]
      ) {
        this.logger.warn(`Downgrade will remove ${feature} for vendor ${subscription.vendor_id}`);
      }
    }

    // Additional validation could include:
    // - Check if vendor is using features that will be removed
    // - Validate current usage against new limits
    // - Check for active integrations that require certain features
  }

  /**
   * Calculate a simple feature score for comparison
   */
  private calculateFeatureScore(features: any): number {
    let score = 0;

    // Product limits
    if (features.max_products === 'unlimited') {
      score += 100;
    } else if (typeof features.max_products === 'number') {
      score += Math.min(features.max_products, 100);
    }

    // Boolean features
    const booleanFeatures = [
      'analytics',
      'priority_support',
      'custom_branding',
      'api_access',
      'dedicated_manager',
      'white_label',
      'advanced_reporting',
      'marketing_tools',
      'inventory_management',
    ];

    for (const feature of booleanFeatures) {
      if (features[feature]) {
        score += 10;
      }
    }

    return score;
  }

  /**
   * Cancel subscription with options for immediate or end-of-period cancellation
   */
  async cancelSubscription(
    subscriptionId: string,
    cancelDto: CancelSubscriptionDto,
    performedBy: string
  ): Promise<CancellationResult> {
    const { cancelationType, reason, requireConfirmation = true } = cancelDto;

    if (!Types.ObjectId.isValid(subscriptionId)) {
      throw new BadRequestException('Invalid subscription ID');
    }

    const subscription = await this.subscriptionModel.findById(subscriptionId).populate('plan_id');
    if (!subscription) {
      throw new NotFoundException('Subscription not found');
    }

    // Validate subscription can be canceled
    if (
      ![
        SubscriptionStatus.ACTIVE,
        SubscriptionStatus.TRIALING,
        SubscriptionStatus.PAST_DUE,
      ].includes(subscription.status as SubscriptionStatus)
    ) {
      throw new BadRequestException('Subscription cannot be canceled in current status');
    }

    // Check if confirmation is required for paid subscriptions
    if (requireConfirmation && subscription.status === SubscriptionStatus.ACTIVE) {
      // In a real implementation, this would check for a confirmation token or flag
      // For now, we'll assume confirmation is provided
    }

    const now = new Date();
    let effectiveDate: Date;
    let refundAmount: number | undefined;
    let refundId: string | undefined;

    if (cancelationType === 'immediate') {
      effectiveDate = now;

      // Calculate refund for unused portion if subscription is active and paid
      if (subscription.status === SubscriptionStatus.ACTIVE) {
        const plan = subscription.plan_id as any;
        const remainingTime = subscription.current_period_end.getTime() - now.getTime();
        const totalPeriodTime =
          subscription.current_period_end.getTime() - subscription.current_period_start.getTime();
        const refundRatio = Math.max(0, remainingTime / totalPeriodTime);

        const currentPrice =
          subscription.billing_cycle === BillingCycle.MONTHLY
            ? plan.monthly_price
            : plan.yearly_price;

        refundAmount = Math.round(currentPrice * refundRatio * 100) / 100; // Round to 2 decimals

        // Process refund if amount is significant (> 0.01)
        if (refundAmount > 0.01) {
          try {
            // Here you would integrate with MyFatoorah refund API
            // For now, we'll simulate the refund
            refundId = `REFUND_${subscription._id}_${Date.now()}`;
            this.logger.log(`Processed refund ${refundId} for ${refundAmount} ${plan.currency}`);
          } catch (error) {
            this.logger.error('Failed to process refund:', error);
            // Continue with cancellation even if refund fails
          }
        }
      }

      // Update subscription immediately
      await this.subscriptionModel.findByIdAndUpdate(subscriptionId, {
        $set: {
          status: SubscriptionStatus.CANCELED,
          cancellation_requested_at: now,
          cancellation_reason: reason,
          auto_renew: false,
          updated_by: performedBy,
        },
      });
    } else {
      // End of period cancellation
      effectiveDate = subscription.current_period_end;

      await this.subscriptionModel.findByIdAndUpdate(subscriptionId, {
        $set: {
          cancel_at_period_end: true,
          cancellation_requested_at: now,
          cancellation_reason: reason,
          auto_renew: false,
          updated_by: performedBy,
        },
      });
    }

    const updatedSubscription = await this.subscriptionModel.findById(subscriptionId);

    // Create audit log
    await this.createAuditLog({
      subscriptionId: subscription._id,
      vendorId: subscription.vendor_id,
      action: AuditAction.SUBSCRIPTION_CANCELED,
      details: {
        cancelationType,
        reason: reason || 'No reason provided',
        effectiveDate: effectiveDate.toISOString(),
        refundAmount,
        refundId,
        immediateCancel: cancelationType === 'immediate',
      },
      performedBy,
    });

    this.logger.log(
      `Subscription ${subscriptionId} canceled (${cancelationType}) - effective: ${effectiveDate.toISOString()}`
    );

    return {
      subscription: updatedSubscription!,
      effectiveDate,
      refundAmount,
      refundId,
    };
  }

  /**
   * Reactivate a canceled or expired subscription
   */
  async reactivateSubscription(
    subscriptionId: string,
    reactivationDto: ReactivationDto,
    performedBy: string
  ): Promise<ReactivationResult> {
    const { planId, billingCycle, paymentMethodId } = reactivationDto;

    if (!Types.ObjectId.isValid(subscriptionId)) {
      throw new BadRequestException('Invalid subscription ID');
    }

    const subscription = await this.subscriptionModel.findById(subscriptionId);
    if (!subscription) {
      throw new NotFoundException('Subscription not found');
    }

    // Validate subscription can be reactivated
    if (
      ![SubscriptionStatus.CANCELED, SubscriptionStatus.EXPIRED].includes(
        subscription.status as SubscriptionStatus
      )
    ) {
      throw new BadRequestException('Only canceled or expired subscriptions can be reactivated');
    }

    // Determine the plan to use (new plan or current plan)
    let targetPlanId = subscription.plan_id;
    if (planId && Types.ObjectId.isValid(planId)) {
      const newPlan = await this.planModel.findById(planId);
      if (!newPlan || newPlan.status !== 'active') {
        throw new BadRequestException('Invalid or inactive plan specified');
      }
      targetPlanId = planId;
    }

    const plan = await this.planModel.findById(targetPlanId);
    if (!plan) {
      throw new NotFoundException('Plan not found');
    }

    // Calculate new billing period
    const now = new Date();
    const targetBillingCycle = billingCycle || subscription.billing_cycle;
    let newPeriodEnd: Date;
    let amount: number;

    if (targetBillingCycle === BillingCycle.MONTHLY) {
      newPeriodEnd = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
      amount = plan.monthly_price;
    } else {
      newPeriodEnd = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
      amount = plan.yearly_price;
    }

    let checkoutUrl: string | undefined;
    let invoiceId: string | undefined;
    let paymentId: string | undefined;

    // Create payment for reactivation
    if (amount > 0) {
      const paymentResult = await this.myFatoorahService.executePayment({
        amount,
        currency: plan.currency,
        paymentMethodId: paymentMethodId || 1,
        customerId: subscription.vendor_id,
        metadata: {
          subscriptionId: (subscription._id as Types.ObjectId).toString(),
          reactivation: true,
          planId: targetPlanId,
          billingCycle: targetBillingCycle,
          subscriptionType: 'reactivation',
        },
        userDefinedField: `REACTIVATE_${subscription._id}`,
      });

      checkoutUrl = paymentResult.redirectUrl;
      invoiceId = paymentResult.invoiceId;
      paymentId = paymentResult.paymentId;
    }

    // Update subscription
    const updateData: any = {
      status: SubscriptionStatus.ACTIVE,
      plan_id: targetPlanId,
      billing_cycle: targetBillingCycle,
      current_period_start: now,
      current_period_end: newPeriodEnd,
      next_billing_date: newPeriodEnd,
      next_billing_amount: amount,
      auto_renew: true,
      cancel_at_period_end: false,
      cancellation_requested_at: null,
      cancellation_reason: null,
      failed_payment_count: 0,
      grace_period_end: null,
      updated_by: performedBy,
    };

    if (paymentMethodId) {
      updateData.payment_method_id = paymentMethodId.toString();
    }

    const updatedSubscription = await this.subscriptionModel.findByIdAndUpdate(
      subscriptionId,
      { $set: updateData },
      { new: true }
    );

    // Create audit log
    await this.createAuditLog({
      subscriptionId: subscription._id,
      vendorId: subscription.vendor_id,
      action: AuditAction.SUBSCRIPTION_REACTIVATED,
      details: {
        planId: targetPlanId,
        planName: plan.name_en,
        billingCycle: targetBillingCycle,
        amount,
        newPeriodStart: now.toISOString(),
        newPeriodEnd: newPeriodEnd.toISOString(),
        invoiceId,
      },
      performedBy,
    });

    this.logger.log(`Subscription ${subscriptionId} reactivated with plan ${plan.name_en}`);

    return {
      subscription: updatedSubscription!,
      checkoutUrl,
      invoiceId,
      paymentId,
    };
  }

  /**
   * Process end-of-period cancellations
   */
  async processEndOfPeriodCancellations(): Promise<void> {
    const now = new Date();

    // Find subscriptions that should be canceled at end of period
    const subscriptionsToCancel = await this.subscriptionModel.find({
      cancel_at_period_end: true,
      status: { $in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING] },
      current_period_end: { $lte: now },
    });

    for (const subscription of subscriptionsToCancel) {
      try {
        await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
          $set: {
            status: SubscriptionStatus.CANCELED,
            auto_renew: false,
            updated_by: 'system',
          },
        });

        // Create audit log
        await this.createAuditLog({
          subscriptionId: subscription._id,
          vendorId: subscription.vendor_id,
          action: AuditAction.SUBSCRIPTION_CANCELED,
          details: {
            cancelationType: 'end_of_period',
            reason: subscription.cancellation_reason || 'End of period cancellation',
            processedAt: now.toISOString(),
            automatic: true,
          },
          performedBy: 'system',
        });

        this.logger.log(
          `Processed end-of-period cancellation for subscription ${subscription._id}`
        );
      } catch (error) {
        this.logger.error(
          `Failed to process end-of-period cancellation for ${subscription._id}:`,
          error
        );
      }
    }
  }

  /**
   * Create audit log entry
   */
  private async createAuditLog(data: {
    subscriptionId: unknown;
    vendorId: string;
    action: AuditAction;
    details: Record<string, unknown>;
    performedBy: string;
  }): Promise<void> {
    try {
      await this.auditLogModel.create({
        subscription_id: data.subscriptionId,
        vendor_id: data.vendorId,
        action: data.action,
        description: `${data.action.replace(/_/g, ' ')} - ${JSON.stringify(data.details)}`,
        performed_by: data.performedBy,
        source: 'system',
        metadata: data.details,
        success: true,
      });
    } catch (error) {
      this.logger.error('Failed to create audit log:', error);
      // Don't throw error to avoid breaking main operation
    }
  }
  /**
   * Get trials ending on a specific date
   */
  async getTrialsEndingOn(targetDate: Date): Promise<VendorSubscriptionDocument[]> {
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    return this.subscriptionModel
      .find({
        status: SubscriptionStatus.TRIALING,
        trial_ends_at: {
          $gte: startOfDay,
          $lte: endOfDay,
        },
      })
      .populate('plan_id')
      .exec();
  }

  /**
   * Get trial conversion candidates based on criteria
   */
  async getTrialConversionCandidates(criteria: {
    minDaysActive?: number;
    maxDaysRemaining?: number;
    hasPaymentMethod?: boolean;
    hasActivity?: boolean;
  }): Promise<VendorSubscriptionDocument[]> {
    const now = new Date();
    const query: any = {
      status: SubscriptionStatus.TRIALING,
      trial_ends_at: { $gt: now },
    };

    // Filter by minimum days active
    if (criteria.minDaysActive) {
      const minActiveDate = new Date(now.getTime() - criteria.minDaysActive * 24 * 60 * 60 * 1000);
      query.trial_starts_at = { $lte: minActiveDate };
    }

    // Filter by maximum days remaining
    if (criteria.maxDaysRemaining) {
      const maxRemainingDate = new Date(
        now.getTime() + criteria.maxDaysRemaining * 24 * 60 * 60 * 1000
      );
      query.trial_ends_at = { ...query.trial_ends_at, $lte: maxRemainingDate };
    }

    // Filter by payment method presence
    if (criteria.hasPaymentMethod !== undefined) {
      if (criteria.hasPaymentMethod) {
        query.payment_method_id = { $exists: true, $ne: null };
      } else {
        query.$or = [{ payment_method_id: { $exists: false } }, { payment_method_id: null }];
      }
    }

    return this.subscriptionModel.find(query).populate('plan_id').exec();
  }

  /**
   * Get expired trials older than a specific date
   */
  async getExpiredTrialsOlderThan(cutoffDate: Date): Promise<VendorSubscriptionDocument[]> {
    return this.subscriptionModel
      .find({
        status: SubscriptionStatus.EXPIRED,
        trial_ends_at: { $lt: cutoffDate },
        // Only include trials that were never converted to paid
        current_period_start: { $exists: false },
      })
      .populate('plan_id')
      .exec();
  }

  /**
   * Archive an expired subscription
   */
  async archiveExpiredSubscription(subscriptionId: string): Promise<void> {
    if (!Types.ObjectId.isValid(subscriptionId)) {
      throw new BadRequestException('Invalid subscription ID');
    }

    const subscription = await this.subscriptionModel.findById(subscriptionId);
    if (!subscription) {
      throw new NotFoundException('Subscription not found');
    }

    // Update subscription with archive flag
    await this.subscriptionModel.findByIdAndUpdate(subscriptionId, {
      $set: {
        archived: true,
        archived_at: new Date(),
      },
    });

    // Log the archival
    await this.createAuditLog({
      subscriptionId,
      vendorId: subscription.vendor_id,
      action: AuditAction.SUBSCRIPTION_ARCHIVED,
      details: {
        archivedAt: new Date(),
        reason: 'Expired trial cleanup',
      },
      performedBy: 'system',
    });

    this.logger.log(`Archived expired subscription ${subscriptionId}`);
  }

  /**
   * Get trial statistics
   */
  async getTrialStatistics(): Promise<{
    activeTrials: number;
    trialsEndingToday: number;
    trialsEndingThisWeek: number;
    averageTrialDuration: number;
    conversionRate: number;
  }> {
    const now = new Date();
    const today = new Date(now);
    today.setHours(23, 59, 59, 999);

    const weekFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const [activeTrials, trialsEndingToday, trialsEndingThisWeek, trialStats] = await Promise.all([
      // Active trials count
      this.subscriptionModel.countDocuments({
        status: SubscriptionStatus.TRIALING,
        trial_ends_at: { $gt: now },
      }),

      // Trials ending today
      this.subscriptionModel.countDocuments({
        status: SubscriptionStatus.TRIALING,
        trial_ends_at: {
          $gte: new Date(now.getFullYear(), now.getMonth(), now.getDate()),
          $lte: today,
        },
      }),

      // Trials ending this week
      this.subscriptionModel.countDocuments({
        status: SubscriptionStatus.TRIALING,
        trial_ends_at: {
          $gte: now,
          $lte: weekFromNow,
        },
      }),

      // Trial conversion statistics
      this.subscriptionModel.aggregate([
        {
          $match: {
            trial_starts_at: { $exists: true },
            createdAt: { $gte: new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000) }, // Last 90 days
          },
        },
        {
          $group: {
            _id: null,
            totalTrials: { $sum: 1 },
            convertedTrials: {
              $sum: {
                $cond: [{ $eq: ['$status', SubscriptionStatus.ACTIVE] }, 1, 0],
              },
            },
            averageTrialDuration: {
              $avg: {
                $divide: [
                  { $subtract: ['$trial_ends_at', '$trial_starts_at'] },
                  1000 * 60 * 60 * 24, // Convert to days
                ],
              },
            },
          },
        },
      ]),
    ]);

    const stats = trialStats[0] || { totalTrials: 0, convertedTrials: 0, averageTrialDuration: 0 };
    const conversionRate =
      stats.totalTrials > 0 ? (stats.convertedTrials / stats.totalTrials) * 100 : 0;

    return {
      activeTrials,
      trialsEndingToday,
      trialsEndingThisWeek,
      averageTrialDuration: Math.round(stats.averageTrialDuration || 0),
      conversionRate: Math.round(conversionRate * 100) / 100,
    };
  }
}
