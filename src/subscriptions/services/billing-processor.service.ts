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
import { PaymentNotificationService } from './payment-notification.service';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import { InvoiceStatus } from '../enums/invoice-status.enum';
import { BillingCycle } from '../enums/billing-cycle.enum';
import { UserRole } from '../../users/schemas/user.enums';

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
  retryDelays: number[]; // Delays in hours for each retry attempt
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
    private readonly subscriptionsService: SubscriptionsService,
    private readonly paymentNotificationService: PaymentNotificationService
  ) {}

  /**
   * Get system user ID for created_by field
   * Selects first user with admin role
   */
  private async getSystemUserId(): Promise<string> {
    try {
      // Import User model dynamically to avoid circular dependency
      const userModel = this.subscriptionModel.db.model('User');

      // Select first user with admin role
      const systemUser = await userModel.findOne({
        $or: [{ role: 'admin' }],
        roles: { $in: ['admin'] },
      });

      if (systemUser) {
        return systemUser._id.toString();
      }

      // Last resort: create a new ObjectId (not ideal but prevents crashes)
      this.logger.warn('No admin user found for billing operations, using generated ObjectId');
      return new Types.ObjectId().toString();
    } catch (error) {
      this.logger.error('Failed to get system user:', error);
      // Last resort: create a new ObjectId (not ideal but prevents crashes)
      return new Types.ObjectId().toString();
    }
  }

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
      // Find subscriptions due for billing
      const subscriptionsDue = await this.getSubscriptionsDueForBilling();
      result.processedSubscriptions = subscriptionsDue.length;

      this.logger.log(`Found ${subscriptionsDue.length} subscriptions due for billing`);

      // Process each subscription
      for (const subscription of subscriptionsDue) {
        try {
          await this.processSubscriptionBilling(subscription);
          result.successfulBillings++;
          this.logger.log(`Successfully billed subscription ${subscription._id as any}`);
        } catch (error) {
          result.failedBillings++;
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          result.errors.push({
            subscriptionId: (subscription._id as any).toString(),
            error: errorMessage,
          });
          this.logger.error(
            `Failed to bill subscription ${subscription._id as any}: ${errorMessage}`
          );
        }
      }

      this.logger.log(
        `Daily billing completed: ${result.successfulBillings} successful, ${result.failedBillings} failed`
      );

      return result;
    } catch (error) {
      this.logger.error('Daily billing processor failed:', error);
      throw error;
    }
  }

  /**
   * Process payment retries with exponential backoff
   * This should be run multiple times daily
   */
  async processPaymentRetries(
    retryConfig: PaymentRetryConfig = this.defaultRetryConfig
  ): Promise<PaymentRetryResult> {
    this.logger.log('Starting payment retry processor');

    const result: PaymentRetryResult = {
      processedInvoices: 0,
      successfulRetries: 0,
      failedRetries: 0,
      maxRetriesReached: 0,
      errors: [],
    };

    try {
      // Find invoices that need retry
      const invoicesForRetry = await this.getInvoicesForRetry(retryConfig);
      result.processedInvoices = invoicesForRetry.length;

      this.logger.log(`Found ${invoicesForRetry.length} invoices for payment retry`);

      // Process each invoice retry
      for (const invoice of invoicesForRetry) {
        try {
          const retryResult = await this.retryInvoicePayment(invoice, retryConfig);

          if (retryResult.success) {
            result.successfulRetries++;
          } else if (retryResult.maxRetriesReached) {
            result.maxRetriesReached++;
            // Handle subscription status update for max retries reached
            await this.handleMaxRetriesReached(invoice);
          } else {
            result.failedRetries++;
          }
        } catch (error) {
          result.failedRetries++;
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          result.errors.push({
            invoiceId: (invoice._id as any).toString(),
            error: errorMessage,
          });
          this.logger.error(
            `Failed to retry payment for invoice ${invoice._id as any}: ${errorMessage}`
          );
        }
      }

      this.logger.log(
        `Payment retry completed: ${result.successfulRetries} successful, ${result.failedRetries} failed, ${result.maxRetriesReached} max retries reached`
      );

      return result;
    } catch (error) {
      this.logger.error('Payment retry processor failed:', error);
      throw error;
    }
  }

  /**
   * Process subscription renewal for a specific subscription
   */
  async processSubscriptionBilling(subscription: VendorSubscriptionDocument): Promise<{
    invoice: InvoiceDocument;
    paymentResult: any;
  }> {
    const plan = await this.planModel.findById(subscription.plan_id);
    if (!plan) {
      throw new Error(`Plan not found for subscription ${subscription._id as any}`);
    }

    // Calculate billing period
    const billingPeriodStart = subscription.next_billing_date || subscription.current_period_end;
    let billingPeriodEnd: Date;

    if (subscription.billing_cycle === BillingCycle.MONTHLY) {
      billingPeriodEnd = new Date(
        billingPeriodStart.getFullYear(),
        billingPeriodStart.getMonth() + 1,
        billingPeriodStart.getDate()
      );
    } else {
      billingPeriodEnd = new Date(
        billingPeriodStart.getFullYear() + 1,
        billingPeriodStart.getMonth(),
        billingPeriodStart.getDate()
      );
    }

    // Generate invoice for the billing period
    const systemUserId = await this.getSystemUserId();
    const invoice = await this.invoicesService.generateInvoiceForBillingPeriod(
      (subscription._id as any).toString(),
      billingPeriodStart,
      billingPeriodEnd,
      systemUserId
    );

    // Attempt payment collection
    const paymentResult = await this.collectPayment(subscription, invoice, plan);

    // Update subscription based on payment result
    await this.updateSubscriptionAfterBilling(
      subscription,
      invoice,
      paymentResult,
      billingPeriodEnd
    );

    return { invoice, paymentResult };
  }

  /**
   * Collect payment for an invoice
   */
  private async collectPayment(
    subscription: VendorSubscriptionDocument,
    invoice: InvoiceDocument,
    plan: SubscriptionPlanDocument
  ): Promise<any> {
    // Handle free subscriptions (amount = 0) - skip payment processing
    if (invoice.amount_total === 0) {
      this.logger.log(
        `Processing free subscription billing for ${subscription._id as any} - skipping payment`
      );

      // Mark invoice as paid immediately for free plans
      await this.invoicesService.updateInvoiceStatus(
        (invoice._id as any).toString(),
        InvoiceStatus.PAID,
        {
          paidAt: new Date(),
          myfatoorahInvoiceId: `FREE_${invoice._id}`,
          myfatoorahPaymentId: undefined,
        }
      );

      // Keep subscription active (no status change needed)
      await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
        $set: {
          status: SubscriptionStatus.ACTIVE,
          failed_payment_count: 0,
        },
        $unset: {
          pending_payment_url: 1,
          pending_payment_invoice_id: 1,
          pending_payment_created_at: 1,
        },
      });

      return {
        success: true,
        invoiceId: `FREE_${invoice._id}`,
        paymentId: undefined,
        redirectUrl: undefined,
        checkoutUrl: undefined,
        isFreePlan: true,
      };
    }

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

      // Change subscription status to PAST_DUE and store checkout URL
      await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
        $set: {
          status: SubscriptionStatus.PAST_DUE, // Set to past_due until payment is completed
          pending_payment_url: paymentResult.redirectUrl,
          pending_payment_invoice_id: paymentResult.invoiceId,
          pending_payment_created_at: new Date(),
        },
      });

      // Send notification to vendor about payment required
      const notificationData = this.paymentNotificationService.createPaymentNotificationData(
        subscription,
        plan,
        'recurring_billing',
        {
          checkoutUrl: paymentResult.redirectUrl,
          invoiceId: (invoice._id as any).toString(),
          dueDate: new Date(),
          expiryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days to pay
        }
      );
      await this.paymentNotificationService.sendPaymentRequiredNotification(notificationData);

      return {
        success: true,
        invoiceId: paymentResult.invoiceId,
        paymentId: paymentResult.paymentId,
        redirectUrl: paymentResult.redirectUrl,
        checkoutUrl: paymentResult.redirectUrl,
      };
    } catch (error) {
      this.logger.error(
        `Payment collection failed for subscription ${subscription._id as any}:`,
        error
      );

      // Handle payment failure - change subscription to PAST_DUE and create checkout URL
      try {
        // Create a new payment request for failed payment
        const retryPaymentResult = await this.myFatoorahService.executePayment({
          amount: invoice.amount_total,
          currency: plan.currency,
          paymentMethodId: 1, // Use payment method 1 for retry
          customerId: subscription.vendor_id,
          metadata: {
            subscriptionId: (subscription._id as any).toString(),
            invoiceId: (invoice._id as any).toString(),
            billingPeriodStart: invoice.billing_period_start.toISOString(),
            billingPeriodEnd: invoice.billing_period_end.toISOString(),
            subscriptionType: 'recurring_billing_retry',
            originalError: error instanceof Error ? error.message : 'Unknown error',
          },
          userDefinedField: `BILLING_RETRY_${subscription._id as any}_${invoice.invoice_number}`,
        });

        // Update subscription status to PAST_DUE with checkout URL
        await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
          $set: {
            status: SubscriptionStatus.PAST_DUE,
            pending_payment_url: retryPaymentResult.redirectUrl,
            pending_payment_invoice_id: retryPaymentResult.invoiceId,
            pending_payment_created_at: new Date(),
            failed_payment_count: (subscription.failed_payment_count || 0) + 1,
          },
        });

        // Update invoice with retry payment details
        await this.invoicesService.updateInvoiceStatus(
          (invoice._id as any).toString(),
          InvoiceStatus.OPEN,
          {
            myfatoorahInvoiceId: retryPaymentResult.invoiceId,
            myfatoorahPaymentId: retryPaymentResult.paymentId,
          }
        );

        // Send payment failure notification with checkout URL
        const failureNotificationData =
          this.paymentNotificationService.createPaymentNotificationData(
            subscription,
            plan,
            'payment_failure',
            {
              checkoutUrl: retryPaymentResult.redirectUrl,
              errorMessage: error instanceof Error ? error.message : 'Unknown error',
              invoiceId: (invoice._id as any).toString(),
              expiryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days to pay
            }
          );
        await this.paymentNotificationService.sendPaymentFailureNotification(
          failureNotificationData
        );
        await this.paymentNotificationService.sendVendorPaymentFailureToAdmins(
          failureNotificationData
        );

        return {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
          checkoutUrl: retryPaymentResult.redirectUrl,
          invoiceId: retryPaymentResult.invoiceId,
          paymentId: retryPaymentResult.paymentId,
          redirectUrl: retryPaymentResult.redirectUrl,
        };
      } catch (retryError) {
        this.logger.error(
          `Failed to create retry payment for subscription ${subscription._id as any}:`,
          retryError
        );

        // Update subscription status to PAST_DUE without checkout URL
        await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
          $set: {
            status: SubscriptionStatus.PAST_DUE,
            failed_payment_count: (subscription.failed_payment_count || 0) + 1,
          },
        });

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
  }

  /**
   * Update subscription after billing attempt
   */
  private async updateSubscriptionAfterBilling(
    subscription: VendorSubscriptionDocument,
    invoice: InvoiceDocument,
    paymentResult: any,
    newPeriodEnd: Date
  ): Promise<void> {
    const updateData: any = {
      last_payment_attempt: new Date(),
    };

    if (paymentResult.success) {
      // Payment initiated successfully or free plan
      updateData.current_period_start = invoice.billing_period_start;
      updateData.current_period_end = newPeriodEnd;
      updateData.next_billing_date = newPeriodEnd;
      updateData.failed_payment_count = 0;
      
      // For free plans, immediately set status to ACTIVE (no webhook needed)
      if (paymentResult.isFreePlan) {
        updateData.status = SubscriptionStatus.ACTIVE;
      }
      // For paid plans, status will be updated to ACTIVE when payment webhook is received
    } else {
      // Payment failed
      updateData.failed_payment_count = (subscription.failed_payment_count || 0) + 1;
      updateData.status = SubscriptionStatus.PAST_DUE;

      // Set grace period if not already set
      if (!subscription.grace_period_end) {
        const gracePeriodEnd = new Date();
        gracePeriodEnd.setDate(gracePeriodEnd.getDate() + this.defaultRetryConfig.gracePeriodDays);
        updateData.grace_period_end = gracePeriodEnd;
      }
    }

    await this.subscriptionModel.findByIdAndUpdate(subscription._id as any, { $set: updateData });
  }

  /**
   * Get subscriptions due for billing
   */
  private async getSubscriptionsDueForBilling(): Promise<VendorSubscriptionDocument[]> {
    const now = new Date();

    return this.subscriptionModel
      .find({
        status: { $in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING] },
        auto_renew: true,
        $or: [{ next_billing_date: { $lte: now } }, { current_period_end: { $lte: now } }],
      })
      .populate('plan_id')
      .exec();
  }

  /**
   * Get invoices that need payment retry
   */
  private async getInvoicesForRetry(retryConfig: PaymentRetryConfig): Promise<InvoiceDocument[]> {
    const now = new Date();

    // Find open invoices with failed payments that are within retry window
    const invoices = await this.invoiceModel
      .find({
        status: InvoiceStatus.OPEN,
        myfatoorah_invoice_id: { $exists: true },
        due_date: { $lt: now },
      })
      .populate('vendor_subscription_id')
      .exec();

    // Filter invoices based on retry logic
    const invoicesForRetry: InvoiceDocument[] = [];

    for (const invoice of invoices) {
      const subscription = invoice.vendor_subscription_id as any;
      if (!subscription || subscription.status !== SubscriptionStatus.PAST_DUE) {
        continue;
      }

      const failedCount = subscription.failed_payment_count || 0;
      if (failedCount >= retryConfig.maxRetries) {
        continue; // Max retries reached
      }

      // Check if enough time has passed for next retry
      const lastAttempt = subscription.last_payment_attempt || invoice.createdAt;
      const hoursSinceLastAttempt = (now.getTime() - lastAttempt.getTime()) / (1000 * 60 * 60);
      const requiredDelay =
        retryConfig.retryDelays[failedCount] ||
        retryConfig.retryDelays[retryConfig.retryDelays.length - 1];

      if (hoursSinceLastAttempt >= requiredDelay) {
        invoicesForRetry.push(invoice);
      }
    }

    return invoicesForRetry;
  }

  /**
   * Retry payment for a specific invoice
   */
  private async retryInvoicePayment(
    invoice: InvoiceDocument,
    retryConfig: PaymentRetryConfig
  ): Promise<{
    success: boolean;
    maxRetriesReached: boolean;
    error?: string;
  }> {
    const subscription = invoice.vendor_subscription_id as any;
    if (!subscription) {
      throw new Error('Subscription not found for invoice');
    }

    const plan = await this.planModel.findById(invoice.plan_id);
    if (!plan) {
      throw new Error('Plan not found for invoice');
    }

    const failedCount = subscription.failed_payment_count || 0;

    // Check if max retries reached
    if (failedCount >= retryConfig.maxRetries) {
      return { success: false, maxRetriesReached: true };
    }

    try {
      // Attempt payment collection
      const paymentResult = await this.collectPayment(subscription, invoice, plan);

      if (paymentResult.success) {
        // Reset failed payment count on successful retry
        await this.subscriptionModel.findByIdAndUpdate(subscription._id as any, {
          $set: {
            failed_payment_count: 0,
            status: SubscriptionStatus.ACTIVE,
            grace_period_end: null,
            last_payment_attempt: new Date(),
          },
        });

        this.logger.log(`Payment retry successful for invoice ${invoice._id as any}`);
        return { success: true, maxRetriesReached: false };
      } else {
        // Increment failed payment count
        await this.subscriptionModel.findByIdAndUpdate(subscription._id as any, {
          $inc: { failed_payment_count: 1 },
          $set: { last_payment_attempt: new Date() },
        });

        return {
          success: false,
          maxRetriesReached: false,
          error: paymentResult.error,
        };
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      // Increment failed payment count
      await this.subscriptionModel.findByIdAndUpdate(subscription._id as any, {
        $inc: { failed_payment_count: 1 },
        $set: { last_payment_attempt: new Date() },
      });

      return {
        success: false,
        maxRetriesReached: false,
        error: errorMessage,
      };
    }
  }

  /**
   * Handle subscriptions that have reached maximum retry attempts
   */
  private async handleMaxRetriesReached(invoice: InvoiceDocument): Promise<void> {
    const subscription = invoice.vendor_subscription_id as any;
    if (!subscription) {
      return;
    }

    // Update subscription status to expired
    const systemUserId = await this.getSystemUserId();
    await this.subscriptionsService.updateSubscriptionStatus(
      (subscription._id as any).toString(),
      SubscriptionStatus.EXPIRED,
      'Maximum payment retry attempts reached',
      systemUserId,
      {
        invoiceId: (invoice._id as any).toString(),
        finalFailedAmount: invoice.amount_total,
        maxRetriesReached: true,
      }
    );

    // Void the invoice since payment failed permanently
    await this.invoicesService.voidInvoice(
      (invoice._id as any).toString(),
      'Maximum payment retry attempts reached'
    );

    this.logger.warn(
      `Subscription ${
        subscription._id as any
      } expired due to max payment retries reached for invoice ${invoice._id as any}`
    );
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

    const now = new Date();

    // Find expired trials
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
        if (subscription.auto_renew && subscription.payment_method_id) {
          // Try to convert to paid subscription
          const conversionResult = await this.convertTrialToPaid(subscription);
          if (conversionResult.success) {
            result.convertedToPaid++;
          } else {
            result.expired++;
          }
        } else {
          // Cancel trial subscription
          const systemUserId = await this.getSystemUserId();
          await this.subscriptionsService.updateSubscriptionStatus(
            (subscription._id as any).toString(),
            SubscriptionStatus.EXPIRED,
            'Trial period ended without payment method',
            systemUserId
          );
          result.expired++;
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        result.errors.push({
          subscriptionId: (subscription._id as any).toString(),
          error: errorMessage,
        });
        this.logger.error(
          `Failed to process trial expiration for ${subscription._id as any}: ${errorMessage}`
        );
      }
    }

    this.logger.log(
      `Trial expiration processing completed: ${result.convertedToPaid} converted, ${result.expired} expired`
    );

    return result;
  }

  /**
   * Convert trial subscription to paid
   */
  private async convertTrialToPaid(
    subscription: VendorSubscriptionDocument
  ): Promise<{ success: boolean; error?: string; checkoutUrl?: any; invoiceId?: any }> {
    try {
      const plan = subscription.plan_id as any;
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
      await this.subscriptionModel.findByIdAndUpdate(subscription._id as any, {
        $set: {
          status: SubscriptionStatus.PAST_DUE, // Set to past_due until payment is completed
          pending_payment_url: paymentResult.redirectUrl,
          pending_payment_invoice_id: paymentResult.invoiceId,
          pending_payment_created_at: new Date(),
        },
      });

      // Send notification to vendor about payment required
      const trialNotificationData = this.paymentNotificationService.createPaymentNotificationData(
        subscription,
        plan,
        'trial_conversion',
        {
          checkoutUrl: paymentResult.redirectUrl,
          dueDate: new Date(),
          expiryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days to pay
        }
      );
      await this.paymentNotificationService.sendPaymentRequiredNotification(trialNotificationData);

      return {
        success: true,
        checkoutUrl: paymentResult.redirectUrl,
        invoiceId: paymentResult.invoiceId,
      };
    } catch (error: any) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      try {
        // Try to create a payment request for failed trial conversion
        const plan = subscription.plan_id as any;
        const amount =
          subscription.billing_cycle === BillingCycle.MONTHLY
            ? plan.monthly_price
            : plan.yearly_price;

        const retryPaymentResult = await this.myFatoorahService.executePayment({
          amount,
          currency: plan.currency,
          paymentMethodId: 1, // Use payment method 1 for retry
          customerId: subscription.vendor_id,
          metadata: {
            subscriptionId: (subscription._id as any).toString(),
            trialConversion: true,
            subscriptionType: 'trial_conversion_retry',
            originalError: errorMessage,
          },
          userDefinedField: `TRIAL_CONVERT_RETRY_${subscription._id as any}`,
        });

        // Update subscription with checkout URL instead of expiring
        await this.subscriptionModel.findByIdAndUpdate(subscription._id as any, {
          $set: {
            status: SubscriptionStatus.PAST_DUE,
            pending_payment_url: retryPaymentResult.redirectUrl,
            pending_payment_invoice_id: retryPaymentResult.invoiceId,
            pending_payment_created_at: new Date(),
            failed_payment_count: (subscription.failed_payment_count || 0) + 1,
          },
        });

        // Send trial conversion failure notification with checkout URL
        const trialFailureNotificationData =
          this.paymentNotificationService.createPaymentNotificationData(
            subscription,
            plan,
            'payment_failure',
            {
              checkoutUrl: retryPaymentResult.redirectUrl,
              errorMessage: `Trial conversion failed: ${errorMessage}`,
              expiryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days to pay
            }
          );
        await this.paymentNotificationService.sendPaymentFailureNotification(
          trialFailureNotificationData
        );
        await this.paymentNotificationService.sendVendorPaymentFailureToAdmins(
          trialFailureNotificationData
        );

        return {
          success: false,
          error: errorMessage,
          checkoutUrl: retryPaymentResult.redirectUrl,
          invoiceId: retryPaymentResult.invoiceId,
        };
      } catch (retryError) {
        this.logger.error(
          `Failed to create retry payment for trial conversion ${subscription._id as any}:`,
          retryError
        );

        // Expire subscription on retry failure
        const systemUserId = await this.getSystemUserId();
        await this.subscriptionsService.updateSubscriptionStatus(
          (subscription._id as any).toString(),
          SubscriptionStatus.EXPIRED,
          `Trial conversion failed: ${errorMessage}`,
          systemUserId
        );

        return { success: false, error: errorMessage };
      }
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
    const matchStage: Record<string, unknown> = {};
    if (dateFrom || dateTo) {
      matchStage.createdAt = {};
      if (dateFrom) (matchStage.createdAt as any).$gte = dateFrom;
      if (dateTo) (matchStage.createdAt as any).$lte = dateTo;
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
            averageRetryAttempts: { $avg: '$failed_payment_count' },
          },
        },
      ]),
      this.invoiceModel.aggregate([
        ...(Object.keys(matchStage).length > 0 ? [{ $match: matchStage }] : []),
        {
          $group: {
            _id: null,
            totalRevenue: {
              $sum: { $cond: [{ $eq: ['$status', InvoiceStatus.PAID] }, '$amount_total', 0] },
            },
            successfulPayments: {
              $sum: { $cond: [{ $eq: ['$status', InvoiceStatus.PAID] }, 1, 0] },
            },
            failedPayments: {
              $sum: { $cond: [{ $eq: ['$status', InvoiceStatus.VOID] }, 1, 0] },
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
      averageRetryAttempts: subStats.averageRetryAttempts || 0,
    };
  }
}
