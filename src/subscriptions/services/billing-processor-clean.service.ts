import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  VendorSubscription,
  VendorSubscriptionDocument,
  SubscriptionPlan,
  SubscriptionPlanDocument,
  Invoice,
  InvoiceDocument,
} from '../schemas';
import { MyFatoorahService } from '../../payments/myfatoorah.service';
import { InvoicesService } from './invoices.service';
import { SubscriptionsService } from './subscriptions.service';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import { InvoiceStatus } from '../enums/invoice-status.enum';
import { BillingCycle } from '../enums/billing-cycle.enum';

export interface BillingProcessorResult {
  processedSubscriptions: number;
  successfulBillings: number;
  failedBillings: number;
  errors: Array<{
    subscriptionId: string;
    error: string;
  }>;
}

export interface PaymentRetryResult {
  processedInvoices: number;
  successfulRetries: number;
  failedRetries: number;
  maxRetriesReached: number;
  errors: Array<{
    invoiceId: string;
    error: string;
  }>;
}

export interface PaymentRetryConfig {
  maxRetries: number;
  retryDelays: number[]; // Hours between retries
  gracePeriodDays: number;
}

@Injectable()
export class BillingProcessorService {
  private readonly logger = new Logger(BillingProcessorService.name);

  // Default retry configuration with exponential backoff
  private readonly defaultRetryConfig: PaymentRetryConfig = {
    maxRetries: 3,
    retryDelays: [24, 72, 168], // 1 day, 3 days, 7 days
    gracePeriodDays: 7,
  };

  constructor(
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>,
    @InjectModel(SubscriptionPlan.name)
    private planModel: Model<SubscriptionPlanDocument>,
    @InjectModel(Invoice.name)
    private invoiceModel: Model<InvoiceDocument>,
    private readonly myFatoorahService: MyFatoorahService,
    private readonly invoicesService: InvoicesService,
    private readonly subscriptionsService: SubscriptionsService
  ) {}

  /**
   * Process all subscriptions due for billing
   * This should be run daily as a scheduled job
   */
  async processDailyBilling(): Promise<BillingProcessorResult> {
    this.logger.log('Starting daily billing processor');

    const result: BillingProcessorResult = {
      processedSubscriptions: 0,
      successfulBillings: 0,
      failedBillings: 0,
      errors: [],
    };

    try {
      // Get subscriptions due for billing
      const subscriptionsDue = await this.getSubscriptionsDueForBilling();
      result.processedSubscriptions = subscriptionsDue.length;

      this.logger.log(`Found ${subscriptionsDue.length} subscriptions due for billing`);

      // Process each subscription
      for (const subscription of subscriptionsDue) {
        try {
          const billingResult = await this.processSubscriptionRenewal(subscription);

          if (billingResult.success) {
            result.successfulBillings++;
          } else {
            result.failedBillings++;
          }
        } catch (error) {
          result.failedBillings++;
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          result.errors.push({
            subscriptionId: (subscription._id as any).toString(),
            error: errorMessage,
          });
          this.logger.error(
            `Failed to process billing for subscription ${subscription._id as any}: ${errorMessage}`
          );
        }
      }

      this.logger.log(
        `Daily billing completed: ${result.successfulBillings}/${result.processedSubscriptions} successful`
      );

      return result;
    } catch (error) {
      this.logger.error('Daily billing processor failed:', error);
      throw error;
    }
  }

  /**
   * Process subscription renewal for a specific subscription
   */
  private async processSubscriptionRenewal(
    subscription: VendorSubscriptionDocument
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const plan = (subscription as any).plan_id as SubscriptionPlanDocument;
      const amount =
        subscription.billing_cycle === BillingCycle.MONTHLY
          ? plan.monthly_price
          : plan.yearly_price;

      // Generate invoice for billing period
      const invoice = await this.invoicesService.generateInvoiceForBillingPeriod(
        (subscription._id as any).toString(),
        subscription.current_period_start,
        subscription.current_period_end,
        'system'
      );

      // Collect payment for the invoice
      const paymentResult = await this.collectPaymentForInvoice(invoice, subscription, plan);

      if (paymentResult.success) {
        // Update subscription billing dates
        await this.updateSubscriptionAfterBilling(subscription, amount);
        return { success: true };
      } else {
        // Handle billing failure
        await this.handleBillingFailure(subscription, paymentResult.error);
        return { success: false, error: paymentResult.error };
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(
        `Subscription renewal failed for ${subscription._id as any}: ${errorMessage}`
      );
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Collect payment for an invoice
   */
  private async collectPaymentForInvoice(
    invoice: InvoiceDocument,
    subscription: VendorSubscriptionDocument,
    plan: SubscriptionPlanDocument
  ): Promise<{ success: boolean; error?: string; invoiceId?: string; paymentId?: string }> {
    try {
      // Create payment through MyFatoorah
      const paymentResult = await this.myFatoorahService.executePayment({
        amount: invoice.amount_total,
        currency: plan.currency,
        paymentMethodId: subscription.payment_method_id
          ? parseInt(subscription.payment_method_id)
          : 0,
        customerId: subscription.vendor_id,
        metadata: {
          subscriptionId: (subscription._id as any).toString(),
          invoiceId: (invoice._id as any).toString(),
          billingPeriodStart: invoice.billing_period_start.toISOString(),
          billingPeriodEnd: invoice.billing_period_end.toISOString(),
          subscriptionType: 'recurring_billing',
        },
        userDefinedField: `BILLING_${subscription._id as any}_${invoice.invoice_number}`,
      });

      // Update invoice with MyFatoorah details
      await this.invoicesService.updateInvoiceStatus(
        (invoice._id as any).toString(),
        InvoiceStatus.OPEN, // Will be updated to PAID when webhook is received
        {
          myfatoorahInvoiceId: paymentResult.invoiceId,
          myfatoorahPaymentId: paymentResult.paymentId,
        }
      );

      // Store checkout URL in subscription for vendor access
      await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
        $set: {
          status: SubscriptionStatus.PAST_DUE, // Set to past_due until payment is completed
          pending_payment_url: paymentResult.redirectUrl,
          pending_payment_invoice_id: paymentResult.invoiceId,
          pending_payment_created_at: new Date(),
        },
      });

      // Send notification to vendor about payment required
      await this.sendPaymentRequiredNotification(
        subscription,
        paymentResult.redirectUrl,
        'recurring_billing'
      );

      return {
        success: true,
        invoiceId: paymentResult.invoiceId,
        paymentId: paymentResult.paymentId,
      };
    } catch (error) {
      this.logger.error(
        `Payment collection failed for subscription ${subscription._id as any}:`,
        error
      );

      // Update invoice status to indicate payment failure
      await this.invoicesService.updateInvoiceStatus(
        (invoice._id as any).toString(),
        InvoiceStatus.OPEN
      );

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Process trial expirations
   * Convert trial subscriptions to paid or cancel them
   */
  async processTrialExpirations(): Promise<{
    processedTrials: number;
    convertedToPaid: number;
    expired: number;
    errors: Array<{ subscriptionId: string; error: string }>;
  }> {
    this.logger.log('Processing trial expirations');

    const result = {
      processedTrials: 0,
      convertedToPaid: 0,
      expired: 0,
      errors: [] as Array<{ subscriptionId: string; error: string }>,
    };

    try {
      // Find expired trials
      const now = new Date();
      const expiredTrials = await this.subscriptionModel
        .find({
          status: SubscriptionStatus.TRIALING,
          trial_ends_at: { $lte: now },
        })
        .populate('plan_id')
        .exec();

      result.processedTrials = expiredTrials.length;

      for (const subscription of expiredTrials) {
        try {
          const conversionResult = await this.convertTrialToPaid(subscription);

          if (conversionResult.success) {
            result.convertedToPaid++;
          } else {
            result.expired++;
          }
        } catch (error) {
          result.expired++;
          result.errors.push({
            subscriptionId: (subscription._id as any).toString(),
            error: error instanceof Error ? error.message : 'Unknown error',
          });
          this.logger.error(
            `Failed to process trial expiration for ${subscription._id as any}: ${
              error instanceof Error ? error.message : 'Unknown error'
            }`
          );
        }
      }

      this.logger.log(
        `Trial expiration processing completed: ${result.convertedToPaid} converted, ${result.expired} expired`
      );

      return result;
    } catch (error) {
      this.logger.error('Trial expiration processing failed:', error);
      throw error;
    }
  }

  /**
   * Convert trial subscription to paid
   */
  private async convertTrialToPaid(
    subscription: VendorSubscriptionDocument
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const plan = (subscription as any).plan_id as SubscriptionPlanDocument;
      const amount =
        subscription.billing_cycle === BillingCycle.MONTHLY
          ? plan.monthly_price
          : plan.yearly_price;

      // Create payment for first billing period
      const paymentResult = await this.myFatoorahService.executePayment({
        amount,
        currency: plan.currency,
        paymentMethodId: subscription.payment_method_id
          ? parseInt(subscription.payment_method_id)
          : 0,
        customerId: subscription.vendor_id,
        metadata: {
          subscriptionId: (subscription._id as any).toString(),
          trialConversion: true,
          subscriptionType: 'trial_conversion',
        },
        userDefinedField: `TRIAL_CONVERT_${subscription._id as any}`,
      });

      // Store checkout URL for vendor access
      await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
        $set: {
          status: SubscriptionStatus.PAST_DUE, // Set to past_due until payment is completed
          pending_payment_url: paymentResult.redirectUrl,
          pending_payment_invoice_id: paymentResult.invoiceId,
          pending_payment_created_at: new Date(),
        },
      });

      // Send notification to vendor about payment required
      await this.sendPaymentRequiredNotification(
        subscription,
        paymentResult.redirectUrl,
        'trial_conversion'
      );

      return {
        success: true,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      // Expire subscription on error
      await this.subscriptionsService.updateSubscriptionStatus(
        (subscription._id as any).toString(),
        SubscriptionStatus.EXPIRED,
        `Trial conversion failed: ${errorMessage}`,
        'system'
      );

      return { success: false, error: errorMessage };
    }
  }

  /**
   * Get subscriptions due for billing
   */
  private async getSubscriptionsDueForBilling(): Promise<VendorSubscriptionDocument[]> {
    const now = new Date();

    return this.subscriptionModel
      .find({
        status: SubscriptionStatus.ACTIVE,
        next_billing_date: { $lte: now },
        auto_renew: true,
      })
      .populate('plan_id')
      .exec();
  }

  /**
   * Update subscription after successful billing
   */
  private async updateSubscriptionAfterBilling(
    subscription: VendorSubscriptionDocument,
    amount: number
  ): Promise<void> {
    const now = new Date();
    let nextBillingDate: Date;

    if (subscription.billing_cycle === BillingCycle.MONTHLY) {
      nextBillingDate = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
    } else {
      nextBillingDate = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
    }

    await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
      $set: {
        current_period_start: now,
        current_period_end: nextBillingDate,
        next_billing_date: nextBillingDate,
        next_billing_amount: amount,
        last_payment_attempt: now,
      },
    });
  }

  /**
   * Handle billing failure
   */
  private async handleBillingFailure(
    subscription: VendorSubscriptionDocument,
    error?: string
  ): Promise<void> {
    const failedCount = (subscription.failed_payment_count || 0) + 1;
    const gracePeriodEnd = new Date();
    gracePeriodEnd.setDate(gracePeriodEnd.getDate() + this.defaultRetryConfig.gracePeriodDays);

    await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
      $set: {
        status: SubscriptionStatus.PAST_DUE,
        failed_payment_count: failedCount,
        grace_period_end: gracePeriodEnd,
        last_payment_attempt: new Date(),
      },
    });

    this.logger.warn(
      `Billing failed for subscription ${subscription._id as any}: ${error || 'Unknown error'}`
    );
  }

  /**
   * Send payment required notification to vendor
   */
  private async sendPaymentRequiredNotification(
    subscription: VendorSubscriptionDocument,
    checkoutUrl: string,
    paymentType: 'trial_conversion' | 'recurring_billing'
  ): Promise<void> {
    try {
      const plan = (subscription as any).plan_id as SubscriptionPlanDocument;
      const amount =
        subscription.billing_cycle === BillingCycle.MONTHLY
          ? plan.monthly_price
          : plan.yearly_price;

      const notificationData = {
        vendorId: subscription.vendor_id,
        subscriptionId: (subscription._id as any).toString(),
        planName: plan.name_en,
        amount,
        currency: plan.currency,
        billingCycle: subscription.billing_cycle,
        checkoutUrl,
        paymentType,
        dueDate: new Date(),
        expiryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days to pay
      };

      // Log notification (actual implementation would send email/SMS/push)
      this.logger.log(
        `Payment required notification for vendor ${subscription.vendor_id}: ${paymentType}, Amount: ${amount} ${plan.currency}`
      );

      // TODO: Implement actual notification sending
      // await this.notificationService.sendPaymentRequired(notificationData);
    } catch (error) {
      this.logger.error('Failed to send payment required notification:', error);
      // Don't throw error as this shouldn't block the billing process
    }
  }

  /**
   * Get billing statistics for monitoring
   */
  async getBillingStatistics(
    dateFrom?: Date,
    dateTo?: Date
  ): Promise<{
    totalSubscriptions: number;
    activeSubscriptions: number;
    pastDueSubscriptions: number;
    trialingSubscriptions: number;
    totalRevenue: number;
    failedPayments: number;
    successfulPayments: number;
    averageRetryAttempts: number;
  }> {
    const matchStage: any = {};
    if (dateFrom || dateTo) {
      matchStage.createdAt = {};
      if (dateFrom) matchStage.createdAt.$gte = dateFrom;
      if (dateTo) matchStage.createdAt.$lte = dateTo;
    }

    const [subscriptionStats, invoiceStats] = await Promise.all([
      this.subscriptionModel.aggregate([
        ...(Object.keys(matchStage).length > 0 ? [{ $match: matchStage }] : []),
        {
          $group: {
            _id: null,
            totalSubscriptions: { $sum: 1 },
            activeSubscriptions: {
              $sum: { $cond: [{ $eq: ['$status', SubscriptionStatus.ACTIVE] }, 1, 0] },
            },
            pastDueSubscriptions: {
              $sum: { $cond: [{ $eq: ['$status', SubscriptionStatus.PAST_DUE] }, 1, 0] },
            },
            trialingSubscriptions: {
              $sum: { $cond: [{ $eq: ['$status', SubscriptionStatus.TRIALING] }, 1, 0] },
            },
          },
        },
      ]),
      this.invoiceModel.aggregate([
        ...(Object.keys(matchStage).length > 0 ? [{ $match: matchStage }] : []),
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$amount_total' },
            failedPayments: {
              $sum: { $cond: [{ $eq: ['$status', InvoiceStatus.FAILED] }, 1, 0] },
            },
            successfulPayments: {
              $sum: { $cond: [{ $eq: ['$status', InvoiceStatus.PAID] }, 1, 0] },
            },
          },
        },
      ]),
    ]);

    const subStats = subscriptionStats[0] || {};
    const invStats = invoiceStats[0] || {};

    return {
      totalSubscriptions: subStats.totalSubscriptions || 0,
      activeSubscriptions: subStats.activeSubscriptions || 0,
      pastDueSubscriptions: subStats.pastDueSubscriptions || 0,
      trialingSubscriptions: subStats.trialingSubscriptions || 0,
      totalRevenue: invStats.totalRevenue || 0,
      failedPayments: invStats.failedPayments || 0,
      successfulPayments: invStats.successfulPayments || 0,
      averageRetryAttempts: 0, // Would be calculated from retry logs
    };
  }
}
