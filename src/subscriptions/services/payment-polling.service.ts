import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  VendorSubscription,
  VendorSubscriptionDocument,
  SubscriptionPlan,
  SubscriptionPlanDocument,
} from '../schemas';
import { PaymentVerificationService } from './payment-verification.service';
import { PaymentNotificationService } from './payment-notification.service';
import { MyFatoorahService } from '../../payments/myfatoorah.service';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import { BillingCycle } from '../enums/billing-cycle.enum';

export interface PollingResult {
  timestamp: Date;
  totalChecked: number;
  successfulPayments: number;
  failedPayments: number;
  inconsistencies: number;
  errors: Array<{
    subscriptionId: string;
    invoiceId: string;
    error: string;
  }>;
  processingTimeMs: number;
}

@Injectable()
export class PaymentPollingService {
  private readonly logger = new Logger(PaymentPollingService.name);
  private isPolling = false;

  constructor(
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>,
    @InjectModel(SubscriptionPlan.name)
    private planModel: Model<SubscriptionPlanDocument>,
    private readonly paymentVerificationService: PaymentVerificationService,
    private readonly paymentNotificationService: PaymentNotificationService,
    private readonly myFatoorahService: MyFatoorahService
  ) {}

  /**
   * Poll payment status every 15 minutes for pending payments
   * This ensures we catch any missed webhooks
   */
  @Cron('*/15 * * * *', {
    name: 'payment-status-polling',
    timeZone: 'UTC',
  })
  async pollPaymentStatus(): Promise<void> {
    if (this.isPolling) {
      this.logger.warn('Payment polling already in progress, skipping');
      return;
    }

    this.isPolling = true;
    const startTime = Date.now();

    try {
      this.logger.log('Starting payment status polling');

      const result = await this.performPaymentPolling();

      this.logger.log(
        `Payment polling completed: ${result.successfulPayments}/${result.totalChecked} successful, ` +
          `${result.inconsistencies} inconsistencies found in ${result.processingTimeMs}ms`
      );

      // Alert on high failure rate
      if (result.totalChecked > 0) {
        const failureRate = result.failedPayments / result.totalChecked;
        if (failureRate > 0.1) {
          // More than 10% failure rate
          await this.sendHighFailureRateAlert(result);
        }
      }

      // Alert on inconsistencies
      if (result.inconsistencies > 0) {
        await this.sendInconsistencyAlert(result);
      }
    } catch (error) {
      this.logger.error('Payment polling failed:', error);
      await this.sendCriticalAlert('Payment polling failed', error);
    } finally {
      this.isPolling = false;
    }
  }

  /**
   * Perform the actual payment polling
   */
  private async performPaymentPolling(): Promise<PollingResult> {
    const startTime = Date.now();
    const result: PollingResult = {
      timestamp: new Date(),
      totalChecked: 0,
      successfulPayments: 0,
      failedPayments: 0,
      inconsistencies: 0,
      errors: [],
      processingTimeMs: 0,
    };

    try {
      // Find subscriptions that need payment status verification
      const subscriptionsToCheck = await this.getSubscriptionsForPolling();
      result.totalChecked = subscriptionsToCheck.length;

      this.logger.log(`Found ${subscriptionsToCheck.length} subscriptions to check`);

      // Process each subscription
      for (const subscription of subscriptionsToCheck) {
        try {
          await this.checkSubscriptionPaymentStatus(subscription, result);
        } catch (error) {
          result.errors.push({
            subscriptionId: (subscription._id as any).toString(),
            invoiceId: subscription.pending_payment_invoice_id || 'unknown',
            error: error instanceof Error ? error.message : 'Unknown error',
          });
          result.failedPayments++;
        }
      }

      result.processingTimeMs = Date.now() - startTime;
      return result;
    } catch (error) {
      result.processingTimeMs = Date.now() - startTime;
      throw error;
    }
  }

  /**
   * Get subscriptions that need payment status checking
   */
  private async getSubscriptionsForPolling(): Promise<VendorSubscriptionDocument[]> {
    const cutoffTime = new Date(Date.now() - 5 * 60 * 1000); // 5 minutes ago

    return this.subscriptionModel
      .find({
        $or: [
          // Subscriptions with pending payments
          {
            pending_payment_invoice_id: { $exists: true, $ne: null },
            status: SubscriptionStatus.PAST_DUE,
            pending_payment_created_at: { $lt: cutoffTime }, // At least 5 minutes old
          },
          // Recently failed subscriptions that might have been paid
          {
            status: SubscriptionStatus.PAST_DUE,
            last_payment_attempt: { $gte: new Date(Date.now() - 60 * 60 * 1000) }, // Last hour
            failed_payment_count: { $gte: 1 },
          },
        ],
      })
      .populate('plan_id')
      .exec();
  }

  /**
   * Check payment status for a specific subscription
   */
  private async checkSubscriptionPaymentStatus(
    subscription: VendorSubscriptionDocument,
    result: PollingResult
  ): Promise<void> {
    const subscriptionId = (subscription._id as any).toString();

    // Determine which invoice/payment to check
    let invoiceId = subscription.pending_payment_invoice_id;
    let paymentId: string | undefined;

    // If no pending payment, try to find the most recent payment attempt
    if (!invoiceId && subscription.myfatoorah_subscription_id) {
      invoiceId = subscription.myfatoorah_subscription_id;
    }

    if (!invoiceId) {
      this.logger.warn(`No invoice ID found for subscription ${subscriptionId}`);
      return;
    }

    // Verify payment status with MyFatoorah
    const verificationResult = await this.paymentVerificationService.verifyAndUpdatePayment(
      invoiceId,
      paymentId
    );

    // Process verification result
    if (verificationResult.isValid) {
      if (verificationResult.status === 'Paid') {
        result.successfulPayments++;
        this.logger.log(`Payment confirmed for subscription ${subscriptionId}`);
      } else if (
        verificationResult.status === 'Failed' ||
        verificationResult.status === 'Canceled'
      ) {
        result.failedPayments++;
        this.logger.log(
          `Payment failed for subscription ${subscriptionId}: ${verificationResult.status}`
        );
      }

      // Check for inconsistencies
      if (verificationResult.discrepancies.length > 0) {
        result.inconsistencies++;
        this.logger.warn(
          `Payment inconsistencies found for subscription ${subscriptionId}: ${verificationResult.discrepancies.join(
            ', '
          )}`
        );

        // Handle payment inconsistencies by creating checkout URL
        await this.handlePaymentInconsistency(subscriptionId, verificationResult.discrepancies);
      }
    } else {
      result.failedPayments++;
      this.logger.error(`Payment verification failed for subscription ${subscriptionId}`);
    }
  }

  /**
   * Manual trigger for payment polling (for testing or emergency)
   */
  async triggerManualPolling(): Promise<PollingResult> {
    this.logger.log('Manual payment polling triggered');
    return this.performPaymentPolling();
  }

  /**
   * Poll specific subscription payment status
   */
  async pollSpecificSubscription(subscriptionId: string): Promise<{
    subscriptionId: string;
    success: boolean;
    paymentStatus: string;
    discrepancies: string[];
    error?: string;
  }> {
    try {
      const subscription = await this.subscriptionModel
        .findById(subscriptionId)
        .populate('plan_id')
        .exec();

      if (!subscription) {
        throw new Error('Subscription not found');
      }

      const invoiceId =
        subscription.pending_payment_invoice_id || subscription.myfatoorah_subscription_id;
      if (!invoiceId) {
        throw new Error('No invoice ID found for subscription');
      }

      const verificationResult = await this.paymentVerificationService.verifyAndUpdatePayment(
        invoiceId
      );

      return {
        subscriptionId,
        success: verificationResult.isValid,
        paymentStatus: verificationResult.status,
        discrepancies: verificationResult.discrepancies,
        error: verificationResult.isValid ? undefined : 'Payment verification failed',
      };
    } catch (error) {
      return {
        subscriptionId,
        success: false,
        paymentStatus: 'error',
        discrepancies: [],
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Get polling statistics
   */
  async getPollingStatistics(hours = 24): Promise<{
    totalPollingRuns: number;
    averageSubscriptionsChecked: number;
    successRate: number;
    inconsistencyRate: number;
    lastPollingRun: Date | null;
  }> {
    // This would typically query a polling log collection
    // For now, return basic statistics
    return {
      totalPollingRuns: 0, // Would be tracked in polling logs
      averageSubscriptionsChecked: 0, // Would be calculated from polling logs
      successRate: 0, // Would be calculated from polling logs
      inconsistencyRate: 0, // Would be calculated from polling logs
      lastPollingRun: null, // Would be stored in polling logs
    };
  }

  /**
   * Send high failure rate alert
   */
  private async sendHighFailureRateAlert(result: PollingResult): Promise<void> {
    const failureRate = ((result.failedPayments / result.totalChecked) * 100).toFixed(2);

    this.logger.error(
      `High payment failure rate detected: ${failureRate}% (${result.failedPayments}/${result.totalChecked})`
    );

    // TODO: Implement alert sending (email, Slack, etc.)
    // await this.alertService.sendAlert({
    //   type: 'high_failure_rate',
    //   message: `Payment polling detected ${failureRate}% failure rate`,
    //   data: result,
    //   priority: 'high'
    // });
  }

  /**
   * Send inconsistency alert
   */
  private async sendInconsistencyAlert(result: PollingResult): Promise<void> {
    this.logger.error(
      `Payment inconsistencies detected: ${result.inconsistencies} subscriptions affected`
    );

    // TODO: Implement alert sending
    // await this.alertService.sendAlert({
    //   type: 'payment_inconsistency',
    //   message: `${result.inconsistencies} payment inconsistencies found during polling`,
    //   data: result,
    //   priority: 'medium'
    // });
  }

  /**
   * Send critical alert for polling failures
   */
  private async sendCriticalAlert(message: string, error: unknown): Promise<void> {
    this.logger.error(`Critical payment polling error: ${message}`, error);

    // TODO: Implement critical alert sending
    // await this.alertService.sendAlert({
    //   type: 'critical_error',
    //   message: `Payment polling critical error: ${message}`,
    //   error: error instanceof Error ? error.message : 'Unknown error',
    //   priority: 'critical'
    // });
  }

  /**
   * Health check for payment polling service
   */
  async healthCheck(): Promise<{
    status: 'healthy' | 'degraded' | 'unhealthy';
    lastPollingRun: Date | null;
    isCurrentlyPolling: boolean;
    recentErrors: number;
  }> {
    return {
      status: 'healthy', // Would be determined based on recent polling success
      lastPollingRun: null, // Would be tracked in service state
      isCurrentlyPolling: this.isPolling,
      recentErrors: 0, // Would be tracked from recent polling runs
    };
  }

  /**
   * Handle payment inconsistency by creating checkout URL and sending notification
   */
  private async handlePaymentInconsistency(
    subscriptionId: string,
    discrepancies: string[]
  ): Promise<void> {
    try {
      this.logger.log(`Handling payment inconsistency for subscription ${subscriptionId}`);

      // Get subscription and plan details
      const subscription = await this.subscriptionModel
        .findById(subscriptionId)
        .populate('plan_id')
        .exec();

      if (!subscription) {
        this.logger.error(`Subscription ${subscriptionId} not found for inconsistency handling`);
        return;
      }

      const plan = subscription.plan_id as any;
      if (!plan) {
        this.logger.error(`Plan not found for subscription ${subscriptionId}`);
        return;
      }

      // Calculate amount based on billing cycle
      const amount =
        subscription.billing_cycle === BillingCycle.MONTHLY
          ? plan.monthly_price
          : plan.yearly_price;

      // Create MyFatoorah checkout URL for payment retry
      const paymentResult = await this.myFatoorahService.executePayment({
        amount,
        currency: plan.currency,
        paymentMethodId: 1, // Use payment method 1 for background payments
        customerId: subscription.vendor_id,
        metadata: {
          subscriptionId: subscriptionId,
          inconsistencyResolution: true,
          discrepancies: discrepancies.join('; '),
          subscriptionType: 'inconsistency_resolution',
        },
        userDefinedField: `INCONSISTENCY_${subscriptionId}_${Date.now()}`,
      });

      // Update subscription with checkout URL
      await this.subscriptionModel.findByIdAndUpdate(subscriptionId, {
        $set: {
          pending_payment_url: paymentResult.redirectUrl,
          pending_payment_invoice_id: paymentResult.invoiceId,
          pending_payment_created_at: new Date(),
        },
      });

      // Create notification data
      const notificationData = this.paymentNotificationService.createPaymentNotificationData(
        subscription,
        plan as any,
        'payment_failure',
        {
          checkoutUrl: paymentResult.redirectUrl,
          errorMessage: `Payment inconsistency detected: ${discrepancies.join('; ')}`,
          expiryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days to pay
        }
      );

      // Send notification to vendor with checkout URL in message
      await this.paymentNotificationService.sendPaymentInconsistencyNotification(
        notificationData,
        paymentResult.redirectUrl
      );

      this.logger.log(
        `Payment inconsistency handled for subscription ${subscriptionId}. Checkout URL: ${paymentResult.redirectUrl}`
      );
    } catch (error) {
      this.logger.error(
        `Failed to handle payment inconsistency for subscription ${subscriptionId}:`,
        error
      );
    }
  }
}
