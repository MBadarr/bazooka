import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  UseGuards,
  Request,
  HttpStatus,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { VendorGuard } from '../../auth/vendor.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { SubscriptionOwnershipGuard, CheckoutRateLimitGuard } from '../guards';
import { SubscriptionsService } from '../services/subscriptions.service';
import { SubscriptionPlansService } from '../services/subscription-plans.service';
import {
  CreateSubscriptionDto,
  ChangePlanDto,
  CancelSubscriptionDto,
  ReactivateSubscriptionDto,
  CheckoutResponseDto,
  SubscriptionResponseDto,
  PlanChangeResponseDto,
  CancellationResponseDto,
  ReactivationResponseDto,
  SubscriptionPlanResponseDto,
} from '../dto';

@ApiTags('Vendor Subscriptions')
@Controller('vendor/subscriptions')
@UseGuards(JwtAuthGuard, VendorGuard)
@ApiBearerAuth()
export class VendorSubscriptionsController {
  constructor(
    private readonly subscriptionsService: SubscriptionsService,
    private readonly subscriptionPlansService: SubscriptionPlansService
  ) {}

  private transformToPlanResponse(plan: any): SubscriptionPlanResponseDto {
    return {
      _id: plan._id?.toString() || plan.id,
      name_en: plan.name_en,
      name_ar: plan.name_ar,
      description_en: plan.description_en,
      description_ar: plan.description_ar,
      slug: plan.slug,
      monthly_price: plan.monthly_price,
      yearly_price: plan.yearly_price,
      currency: plan.currency,
      trial_period_days: plan.trial_period_days,
      features: plan.features,
      status: plan.status,
      plan_type: plan.plan_type,
      is_premium: plan.is_premium,
      is_popular: plan.is_popular,
      is_enterprise: plan.is_enterprise,
      color: plan.color,
      icon: plan.icon,
      sort_order: plan.sort_order,
      created_by: plan.created_by,
      updated_by: plan.updated_by,
      createdAt: plan.createdAt,
      updatedAt: plan.updatedAt,
    };
  }

  private transformToSubscriptionResponse(subscription: any): SubscriptionResponseDto {
    return {
      id: subscription._id?.toString() || subscription.id,
      vendor_id: subscription.vendor_id,
      plan_id: subscription.plan_id
        ? this.transformToPlanResponse(subscription.plan_id)
        : subscription.plan_id,
      status: subscription.status,
      start_date: subscription.start_date,
      trial_starts_at: subscription.trial_starts_at,
      trial_ends_at: subscription.trial_ends_at,
      current_period_start: subscription.current_period_start,
      current_period_end: subscription.current_period_end,
      billing_cycle: subscription.billing_cycle,
      auto_renew: subscription.auto_renew,
      cancel_at_period_end: subscription.cancel_at_period_end,
      cancellation_requested_at: subscription.cancellation_requested_at,
      cancellation_reason: subscription.cancellation_reason,
      next_billing_date: subscription.next_billing_date,
      next_billing_amount: subscription.next_billing_amount,
      failed_payment_count: subscription.failed_payment_count,
      last_payment_attempt: subscription.last_payment_attempt,
      grace_period_end: subscription.grace_period_end,
      createdAt: subscription.createdAt,
      updatedAt: subscription.updatedAt,
    };
  }

  @Get('plans')
  @ApiOperation({ summary: 'Get available subscription plans for vendors' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Available subscription plans retrieved successfully',
    type: [SubscriptionPlanResponseDto],
  })
  @ResponseMessage('Available subscription plans retrieved successfully')
  async getAvailablePlans(): Promise<SubscriptionPlanResponseDto[]> {
    const plans = await this.subscriptionPlansService.getActivePlans();
    return plans.map((plan) => this.transformToPlanResponse(plan));
  }

  @Get('plans/:id')
  @ApiOperation({ summary: 'Get subscription plan details' })
  @ApiParam({ name: 'id', description: 'Plan ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Subscription plan details retrieved successfully',
    type: SubscriptionPlanResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Subscription plan not found',
  })
  @ResponseMessage('Subscription plan details retrieved successfully')
  async getPlanDetails(@Param('id') planId: string): Promise<SubscriptionPlanResponseDto> {
    const plan = await this.subscriptionPlansService.findById(planId);
    if (!plan) {
      throw new NotFoundException('Subscription plan not found');
    }
    return this.transformToPlanResponse(plan);
  }

  @Get()
  @ApiOperation({ summary: 'Get vendor current subscription' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Vendor subscription retrieved successfully',
    type: SubscriptionResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No active subscription found',
  })
  @ResponseMessage('Vendor subscription retrieved successfully')
  async getCurrentSubscription(@Request() req: any): Promise<SubscriptionResponseDto | null> {
    const vendorId = req.user.id;
    const subscription = await this.subscriptionsService.getVendorSubscription(vendorId);

    if (!subscription) {
      throw new NotFoundException('No active subscription found');
    }

    return this.transformToSubscriptionResponse(subscription);
  }

  @Post('checkout')
  @UseGuards(CheckoutRateLimitGuard)
  @ApiOperation({ summary: 'Create new subscription and get checkout URL' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Subscription created successfully, checkout URL provided',
    type: CheckoutResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid request data or vendor already has active subscription',
  })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: 'Vendor already has an active subscription',
  })
  @ResponseMessage('Subscription created successfully')
  async createSubscription(
    @Body() createSubscriptionDto: CreateSubscriptionDto,
    @Request() req: any
  ): Promise<CheckoutResponseDto> {
    const vendorId = req.user.id;

    try {
      const result = await this.subscriptionsService.createSubscription(
        {
          vendorId,
          planId: createSubscriptionDto.planId,
          billingCycle: createSubscriptionDto.billingCycle,
          autoRenew: createSubscriptionDto.autoRenew,
          paymentMethodId: createSubscriptionDto.paymentMethodId,
          customerInfo: createSubscriptionDto.customerInfo,
          metadata: createSubscriptionDto.metadata,
        },
        vendorId
      );

      return {
        subscription: this.transformToSubscriptionResponse(result.subscription),
        checkoutUrl: result.checkoutUrl,
        invoiceId: result.invoiceId,
        paymentId: result.paymentId,
      };
    } catch (error) {
      if (error instanceof BadRequestException || error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException('Failed to create subscription');
    }
  }

  @Put('upgrade')
  @ApiOperation({ summary: 'Upgrade subscription plan' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Subscription upgraded successfully',
    type: PlanChangeResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid upgrade request or target plan does not represent an upgrade',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Subscription or target plan not found',
  })
  @ResponseMessage('Subscription upgraded successfully')
  async upgradeSubscription(
    @Body() changePlanDto: ChangePlanDto,
    @Request() req: any
  ): Promise<PlanChangeResponseDto> {
    const vendorId = req.user.id;
    const subscription = await this.subscriptionsService.getVendorSubscription(vendorId);

    if (!subscription) {
      throw new NotFoundException('No active subscription found');
    }

    const effectiveDate = changePlanDto.effectiveDate
      ? new Date(changePlanDto.effectiveDate)
      : undefined;

    const result = await this.subscriptionsService.upgradePlan(
      (subscription._id as any).toString(),
      {
        newPlanId: changePlanDto.newPlanId,
        newBillingCycle: changePlanDto.newBillingCycle,
        effectiveDate,
        prorationBehavior: changePlanDto.prorationBehavior,
      },
      vendorId
    );

    return {
      subscription: this.transformToSubscriptionResponse(result.subscription),
      prorationAmount: result.prorationAmount,
      checkoutUrl: result.checkoutUrl,
      invoiceId: result.invoiceId,
      paymentId: result.paymentId,
      effectiveDate: result.effectiveDate,
    };
  }

  @Put('downgrade')
  @ApiOperation({ summary: 'Downgrade subscription plan' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Subscription downgraded successfully',
    type: PlanChangeResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid downgrade request or current usage exceeds new plan limits',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Subscription or target plan not found',
  })
  @ResponseMessage('Subscription downgraded successfully')
  async downgradeSubscription(
    @Body() changePlanDto: ChangePlanDto,
    @Request() req: any
  ): Promise<PlanChangeResponseDto> {
    const vendorId = req.user.id;
    const subscription = await this.subscriptionsService.getVendorSubscription(vendorId);

    if (!subscription) {
      throw new NotFoundException('No active subscription found');
    }

    const effectiveDate = changePlanDto.effectiveDate
      ? new Date(changePlanDto.effectiveDate)
      : undefined;

    const result = await this.subscriptionsService.downgradePlan(
      (subscription._id as any).toString(),
      {
        newPlanId: changePlanDto.newPlanId,
        newBillingCycle: changePlanDto.newBillingCycle,
        effectiveDate,
        prorationBehavior: changePlanDto.prorationBehavior,
      },
      vendorId
    );

    return {
      subscription: this.transformToSubscriptionResponse(result.subscription),
      prorationAmount: result.prorationAmount,
      checkoutUrl: result.checkoutUrl,
      invoiceId: result.invoiceId,
      paymentId: result.paymentId,
      effectiveDate: result.effectiveDate,
    };
  }

  @Post('cancel')
  @ApiOperation({ summary: 'Cancel subscription' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Subscription canceled successfully',
    type: CancellationResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid cancellation request or subscription cannot be canceled',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Subscription not found',
  })
  @ResponseMessage('Subscription canceled successfully')
  async cancelSubscription(
    @Body() cancelSubscriptionDto: CancelSubscriptionDto,
    @Request() req: any
  ): Promise<CancellationResponseDto> {
    const vendorId = req.user.id;
    const subscription = await this.subscriptionsService.getVendorSubscription(vendorId);

    if (!subscription) {
      throw new NotFoundException('No active subscription found');
    }

    const result = await this.subscriptionsService.cancelSubscription(
      (subscription._id as any).toString(),
      {
        cancelationType: cancelSubscriptionDto.cancelationType,
        reason: cancelSubscriptionDto.reason,
        requireConfirmation: cancelSubscriptionDto.requireConfirmation,
      },
      vendorId
    );

    return {
      subscription: this.transformToSubscriptionResponse(result.subscription),
      effectiveDate: result.effectiveDate,
      refundAmount: result.refundAmount,
      refundId: result.refundId,
    };
  }

  @Post('reactivate')
  @ApiOperation({ summary: 'Reactivate canceled or expired subscription' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Subscription reactivated successfully',
    type: ReactivationResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid reactivation request or subscription cannot be reactivated',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Subscription not found',
  })
  @ResponseMessage('Subscription reactivated successfully')
  async reactivateSubscription(
    @Body() reactivateSubscriptionDto: ReactivateSubscriptionDto,
    @Request() req: any
  ): Promise<ReactivationResponseDto> {
    const vendorId = req.user.id;

    // Find the most recent canceled or expired subscription
    const subscription = await this.subscriptionsService.getVendorSubscription(vendorId);

    if (!subscription) {
      throw new NotFoundException('No subscription found for reactivation');
    }

    const result = await this.subscriptionsService.reactivateSubscription(
      (subscription._id as any).toString(),
      {
        planId: reactivateSubscriptionDto.planId,
        billingCycle: reactivateSubscriptionDto.billingCycle,
        paymentMethodId: reactivateSubscriptionDto.paymentMethodId,
      },
      vendorId
    );

    return {
      subscription: this.transformToSubscriptionResponse(result.subscription),
      checkoutUrl: result.checkoutUrl,
      invoiceId: result.invoiceId,
      paymentId: result.paymentId,
    };
  }
}
