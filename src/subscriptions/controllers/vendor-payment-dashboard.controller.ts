import {
  Controller,
  Get,
  Post,
  Param,
  UseGuards,
  Request,
  HttpStatus,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { VendorGuard } from '../../auth/vendor.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { SubscriptionsService } from '../services/subscriptions.service';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { VendorSubscription, VendorSubscriptionDocument } from '../schemas';

export class PendingPaymentResponseDto {
  subscriptionId!: string;
  planName!: string;
  amount!: number;
  currency!: string;
  billingCycle!: string;
  checkoutUrl!: string;
  invoiceId!: string;
  createdAt!: Date;
  expiryDate!: Date;
  paymentType!: string;
  daysRemaining!: number;
}

@ApiTags('Vendor Payment Dashboard')
@Controller('vendor/payment-dashboard')
@UseGuards(JwtAuthGuard, VendorGuard)
@ApiBearerAuth()
export class VendorPaymentDashboardController {
  constructor(
    private readonly subscriptionsService: SubscriptionsService,
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>
  ) {}

  @Get('pending-payment')
  @ApiOperation({
    summary: 'Get pending payment details for vendor',
    description: 'Returns checkout URL and payment details if vendor has pending payment',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Pending payment details retrieved successfully',
    type: PendingPaymentResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No pending payment found',
  })
  @ResponseMessage('Pending payment details retrieved successfully')
  async getPendingPayment(
    @Request() req: { user: { id: string } }
  ): Promise<PendingPaymentResponseDto | null> {
    const vendorId = req.user.id;

    const subscription = await this.subscriptionModel
      .findOne({
        vendor_id: vendorId,
        pending_payment_url: { $exists: true, $ne: null },
        status: 'past_due',
      })
      .populate('plan_id')
      .exec();

    if (!subscription) {
      throw new NotFoundException('No pending payment found');
    }

    const plan = subscription.plan_id as any;
    if (!plan) {
      throw new NotFoundException('Subscription plan not found');
    }
    const expiryDate = new Date(
      subscription.pending_payment_created_at!.getTime() + 7 * 24 * 60 * 60 * 1000
    );
    const daysRemaining = Math.ceil((expiryDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));

    // Determine payment type
    let paymentType = 'Subscription Renewal';
    if (subscription.status === 'past_due' && subscription.trial_ends_at) {
      const trialEndDate = new Date(subscription.trial_ends_at);
      const now = new Date();
      if (now > trialEndDate && now.getTime() - trialEndDate.getTime() < 30 * 24 * 60 * 60 * 1000) {
        paymentType = 'Trial Conversion';
      }
    }

    return {
      subscriptionId: (subscription._id as any).toString(),
      planName: plan.name_en,
      amount: subscription.billing_cycle === 'monthly' ? plan.monthly_price : plan.yearly_price,
      currency: plan.currency,
      billingCycle: subscription.billing_cycle,
      checkoutUrl: subscription.pending_payment_url!,
      invoiceId: subscription.pending_payment_invoice_id!,
      createdAt: subscription.pending_payment_created_at!,
      expiryDate,
      paymentType,
      daysRemaining: Math.max(0, daysRemaining),
    };
  }

  @Post('complete-payment/:subscriptionId')
  @ApiOperation({
    summary: 'Redirect vendor to complete payment',
    description: 'Returns the checkout URL for the vendor to complete payment',
  })
  @ApiParam({ name: 'subscriptionId', description: 'Subscription ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Checkout URL retrieved successfully',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Subscription or pending payment not found',
  })
  @ResponseMessage('Checkout URL retrieved successfully')
  async completePayment(
    @Param('subscriptionId') subscriptionId: string,
    @Request() req: { user: { id: string } }
  ): Promise<{ checkoutUrl: string; invoiceId: string }> {
    const vendorId = req.user.id;

    const subscription = await this.subscriptionModel.findOne({
      _id: subscriptionId,
      vendor_id: vendorId,
      pending_payment_url: { $exists: true, $ne: null },
    });

    if (!subscription) {
      throw new NotFoundException('Subscription or pending payment not found');
    }

    // Check if payment hasn't expired (7 days)
    const expiryDate = new Date(
      subscription.pending_payment_created_at!.getTime() + 7 * 24 * 60 * 60 * 1000
    );
    if (new Date() > expiryDate) {
      throw new BadRequestException('Payment link has expired. Please contact support.');
    }

    return {
      checkoutUrl: subscription.pending_payment_url!,
      invoiceId: subscription.pending_payment_invoice_id!,
    };
  }

  @Get('payment-history')
  @ApiOperation({
    summary: 'Get vendor payment history',
    description: 'Returns list of all payments made by the vendor',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment history retrieved successfully',
  })
  @ResponseMessage('Payment history retrieved successfully')
  async getPaymentHistory(@Request() req: { user: { id: string } }): Promise<any[]> {
    const vendorId = req.user.id;

    // This would typically fetch from a payments/invoices collection
    // For now, return subscription history
    const subscriptions = await this.subscriptionModel
      .find({ vendor_id: vendorId })
      .populate('plan_id')
      .sort({ createdAt: -1 })
      .exec();

    return subscriptions
      .filter((sub) => sub.plan_id) // Filter out subscriptions with null plans
      .map((sub) => {
        const plan = sub.plan_id as any;
        return {
          subscriptionId: (sub._id as any).toString(),
          planName: plan?.name_en || 'Unknown Plan',
          amount: sub.billing_cycle === 'monthly' ? plan?.monthly_price : plan?.yearly_price,
          currency: plan?.currency || 'KWD',
          status: sub.status,
          billingCycle: sub.billing_cycle,
          createdAt: sub.createdAt,
          currentPeriodStart: sub.current_period_start,
          currentPeriodEnd: sub.current_period_end,
          nextBillingDate: sub.next_billing_date,
        };
      });
  }

  @Get('subscription-status')
  @ApiOperation({
    summary: 'Get current subscription status',
    description: 'Returns current subscription status and next billing information',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Subscription status retrieved successfully',
  })
  @ResponseMessage('Subscription status retrieved successfully')
  async getSubscriptionStatus(@Request() req: { user: { id: string } }): Promise<any> {
    const vendorId = req.user.id;

    const subscription = await this.subscriptionsService.getVendorSubscription(vendorId);

    if (!subscription) {
      throw new NotFoundException('No active subscription found');
    }

    const plan = subscription.plan_id as any;
    if (!plan) {
      throw new NotFoundException('Subscription plan not found');
    }
    const hasPendingPayment = !!(subscription as any).pending_payment_url;

    return {
      subscriptionId: (subscription._id as any).toString(),
      status: subscription.status,
      planName: plan.name_en,
      billingCycle: subscription.billing_cycle,
      currentPeriodStart: subscription.current_period_start,
      currentPeriodEnd: subscription.current_period_end,
      nextBillingDate: subscription.next_billing_date,
      nextBillingAmount: subscription.next_billing_amount,
      hasPendingPayment,
      isInTrial: subscription.status === 'trialing',
      trialEndsAt: subscription.trial_ends_at,
      autoRenew: subscription.auto_renew,
    };
  }
}
