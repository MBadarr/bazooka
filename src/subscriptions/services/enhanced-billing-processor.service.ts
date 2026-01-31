import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  VendorSubscription,
  VendorSubscriptionDocument,
  SubscriptionPlan,
  SubscriptionPlanDocument,
  Invoice,
  InvoiceDocument,
  PaymentMethod,
  PaymentMethodDocument,
} from '../schemas';
import { MyFatoorahService } from '../../payments/myfatoorah.service';
import { MyFatoorahTokenizationService } from '../../payments/services/myfatoorah-tokenization.service';
import { MyFatoorahRecurringPaymentService } from '../../payments/services/myfatoorah-recurring-payment.service';
import { InvoicesService } from './invoices.service';
import { SubscriptionsService } from './subscriptions.service';
import { SubscriptionStatusManagerService } from './subscription-status-manager.service';
import { PaymentStatusPollingService } from './payment-status-polling.service';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import { InvoiceStatus } from '../enums/invoice-status.enum';
import { BillingCycle } from '../enums/billing-cycle.enum';

export interface EnhancedBillingResult {
  processedSubscriptions: number;
  successfulBillings: number;
  failedBillings: number;
  tokenizedPayments: number;
  recurringPayments: number;
  regularPayments: number;
  errors: Array<{
    subscriptionId: string;
    error: string;
    billingStrategy: string;
  }>;
}

export interface BillingStrategy {
  type: 'tokenized' | 'recurring' | 'regular';
  paymentMethodId?: string;
  tokenId?: string;
  recurringId?: string;
}

@Injectable()
export class EnhancedBillingProcessorService {
  private readonly logger = new Logger(EnhancedBillingProcessorService.name);

  constructor(
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>,
    @InjectModel(SubscriptionPlan.name)
    private planModel: Model<SubscriptionPlanDocument>,
    @InjectModel(Invoice.name)
    private invoiceModel: Model<InvoiceDocument>,
    @InjectModel(PaymentMethod.name)
    private paymentMethodModel: Model<PaymentMethodDocument>,
    private readonly myFatoorahService: MyFatoorahService,
    private readonly tokenizationService: MyFatoorahTokenizationService,
    private readonly recurringPaymentService: MyFatoorahRecurringPaymentService,
    private readonly invoicesService: InvoicesService,
    private readonly subscriptionsService: SubscriptionsService,
    private readonly statusManagerService: SubscriptionStatusManagerService,
    private readonly pollingService: PaymentStatusPollingService
  ) {}

  /**
   * Enhanced daily billing processor with tokenized payment support
   */
  async processEnhancedDailyBilling(): Promise<EnhancedBillingResult> {
    this.logger.log('Starting enhanced daily billing processor with tokenized payment support');

    const result: EnhancedBillingResult = {
      processedSubscriptions: 0,
      successfulBillings: 0,
      failedBillings: 0,
      tokenizedPayments: 0,
      recurringPayments: 0,
      regularPayments: 0,
      errors: [],
    };

    try {
      // Find subscriptions due for billing
      const subscriptionsDue = await this.getSubscriptionsDueForBilling();
      result.processedSubscriptions = subscriptionsDue.length;

      this.logger.log(`Found ${subscriptionsDue.length} subscriptions due for billing`);

      // Process each subscription with appropriate billing strategy
      for (const subscription of subscriptionsDue) {
        try {
          const billingStrategy = await this.determineBillingStrategy(subscription);
          const billingResult = await this.processSubscriptionWithStrategy(
            subscription,
            billingStrategy
          );

          if (billingResult.success) {
            result.successfulBillings++;

            // Track billing strategy usage
            switch (billingStrategy.type) {
              case 'tokenized':
                result.tokenizedPayments++;
                break;
              case 'recurring':
                result.recurringPayments++;
                break;
              case 'regular':
                result.regularPayments++;
                break;
            }

            this.logger.log(
              `Successfully billed subscription ${subscription._id} using ${billingStrategy.type} strategy`
            );
          } else {
            result.failedBillings++;
            result.errors.push({
              subscriptionId: String(subscription._id),
              error: billingResult.error || 'Unknown error',
              billingStrategy: billingStrategy.type,
            });
          }
        } catch (error) {
          result.failedBillings++;
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          result.errors.push({
            subscriptionId: String(subscription._id),
            error: errorMessage,
            billingStrategy: 'unknown',
          });
          this.logger.error(`Failed to bill subscription ${subscription._id}: ${errorMessage}`);
        }
      }

      this.logger.log(
        `Enhanced billing completed: ${result.successfulBillings} successful (${result.tokenizedPayments} tokenized, ${result.recurringPayments} recurring, ${result.regularPayments} regular), ${result.failedBillings} failed`
      );

      return result;
    } catch (error) {
      this.logger.error('Enhanced daily billing processor failed:', error);
      throw error;
    }
  }

  /**
   * Determine the best billing strategy for a subscription
   */
  private async determineBillingStrategy(
    subscription: VendorSubscriptionDocument
  ): Promise<BillingStrategy> {
    // Check if subscription has MyFatoorah recurring payment setup
    if (
      subscription.myfatoorah_subscription_id &&
      subscription.metadata &&
      typeof subscription.metadata === 'object' &&
      'recurringPayment' in subscription.metadata &&
      subscription.metadata.recurringPayment &&
      typeof subscription.metadata.recurringPayment === 'object' &&
      'recurringId' in subscription.metadata.recurringPayment
    ) {
      return {
        type: 'recurring',
        recurringId: String(
          (subscription.metadata.recurringPayment as Record<string, unknown>).recurringId
        ),
      };
    }

    // Check if vendor has stored payment tokens
    const tokenizedPaymentMethod = await this.paymentMethodModel
      .findOne({
        vendor_id: subscription.vendor_id,
        myfatoorah_token: { $exists: true, $ne: null },
        is_active: true,
      })
      .exec();

    if (tokenizedPaymentMethod && tokenizedPaymentMethod.myfatoorah_token) {
      return {
        type: 'tokenized',
        tokenId: tokenizedPaymentMethod.myfatoorah_token_id,
        paymentMethodId: String(tokenizedPaymentMethod._id),
      };
    }

    // Fall back to regular payment method
    return {
      type: 'regular',
      paymentMethodId: subscription.payment_method_id,
    };
  }

  /**
   * Process subscription billing using the determined strategy
   */
  private async processSubscriptionWithStrategy(
    subscription: VendorSubscriptionDocument,
    strategy: BillingStrategy
  ): Promise<{ success: boolean; error?: string; invoiceId?: string; paymentId?: string }> {
    const plan = await this.planModel.findById(subscription.plan_id);
    if (!plan) {
      throw new Error(`Plan not found for subscription ${subscription._id}`);
    }

    // Calculate billing amount
    const amount =
      subscription.billing_cycle === BillingCycle.MONTHLY ? plan.monthly_price : plan.yearly_price;

    // Handle free subscriptions (amount = 0) - skip payment processing
    if (amount === 0) {
      this.logger.log(
        `Processing free subscription billing for ${subscription._id} - skipping payment`
      );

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

      // Generate invoice
      const invoice = await this.invoicesService.generateInvoiceForBillingPeriod(
        String(subscription._id),
        billingPeriodStart,
        billingPeriodEnd,
        'system'
      );

      // Mark invoice as paid immediately for free plans
      await this.invoicesService.updateInvoiceStatus(String(invoice._id), InvoiceStatus.PAID, {
        paidAt: new Date(),
        myfatoorahInvoiceId: `FREE_${invoice._id}`,
        myfatoorahPaymentId: undefined,
      });

      // Update subscription to keep it active
      await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
        $set: {
          status: SubscriptionStatus.ACTIVE,
          current_period_start: billingPeriodStart,
          current_period_end: billingPeriodEnd,
          next_billing_date: billingPeriodEnd,
          next_billing_amount: 0,
          failed_payment_count: 0,
          last_payment_attempt: new Date(),
        },
        $unset: {
          pending_payment_url: 1,
          pending_payment_invoice_id: 1,
          pending_payment_created_at: 1,
          grace_period_end: 1,
        },
      });

      return {
        success: true,
        invoiceId: `FREE_${invoice._id}`,
        paymentId: undefined,
      };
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

    // Generate invoice
    const invoice = await this.invoicesService.generateInvoiceForBillingPeriod(
      String(subscription._id),
      billingPeriodStart,
      billingPeriodEnd,
      'system'
    );

    // Process payment based on strategy
    switch (strategy.type) {
      case 'tokenized':
        return await this.processTokenizedPayment(subscription, invoice, amount, plan.currency);

      case 'recurring':
        return await this.processRecurringPayment(subscription, invoice, strategy.recurringId!);

      case 'regular':
        return await this.processRegularPayment(subscription, invoice, plan);

      default:
        throw new Error(`Unknown billing strategy: ${strategy.type}`);
    }
  }

  /**
   * Process payment using stored token
   */
  private async processTokenizedPayment(
    subscription: VendorSubscriptionDocument,
    invoice: InvoiceDocument,
    amount: number,
    currency: string
  ): Promise<{ success: boolean; error?: string; invoiceId?: string; paymentId?: string }> {
    try {
      this.logger.log(`Processing tokenized payment for subscription ${subscription._id}`);

      const paymentResult = await this.tokenizationService.processSubscriptionPaymentWithToken(
        String(subscription._id),
        amount,
        currency
      );

      if (paymentResult.success) {
        // Use status manager to handle successful payment
        await this.statusManagerService.handlePaymentStatusUpdate({
          subscriptionId: String(subscription._id),
          invoiceId: paymentResult.invoiceId,
          paymentId: paymentResult.paymentId,
          paymentStatus: 'success',
          amount,
          currency,
          paymentMethod: 'tokenized',
          metadata: {
            billingStrategy: 'tokenized',
            processedAt: new Date(),
          },
        });

        this.logger.log(`Tokenized payment successful for subscription ${subscription._id}`);

        return {
          success: true,
          invoiceId: paymentResult.invoiceId,
          paymentId: paymentResult.paymentId,
        };
      } else {
        // Use status manager to handle failed payment
        await this.statusManagerService.handlePaymentStatusUpdate({
          subscriptionId: String(subscription._id),
          invoiceId: String(invoice._id),
          paymentStatus: 'failed',
          amount,
          currency,
          paymentMethod: 'tokenized',
          failureReason: paymentResult.error || 'Tokenized payment failed',
          metadata: {
            billingStrategy: 'tokenized',
            processedAt: new Date(),
          },
        });

        return {
          success: false,
          error: paymentResult.error || 'Tokenized payment failed',
        };
      }
    } catch (error) {
      this.logger.error(`Tokenized payment failed for subscription ${subscription._id}:`, error);
      await this.handleFailedPayment(
        subscription,
        invoice,
        error instanceof Error ? error.message : 'Unknown error'
      );

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Process payment using MyFatoorah recurring payment
   */
  private async processRecurringPayment(
    subscription: VendorSubscriptionDocument,
    invoice: InvoiceDocument,
    recurringId: string
  ): Promise<{ success: boolean; error?: string; invoiceId?: string; paymentId?: string }> {
    try {
      this.logger.log(`Processing recurring payment for subscription ${subscription._id}`);

      // For recurring payments, MyFatoorah handles the execution automatically
      // We just need to verify the recurring payment is active and update our records
      const recurringDetails = await this.recurringPaymentService.getRecurringPayment(recurringId);

      if (recurringDetails.isSuccess && recurringDetails.data.isActive) {
        // Update invoice to pending status - it will be updated when webhook is received
        await this.invoicesService.updateInvoiceStatus(String(invoice._id), InvoiceStatus.OPEN);

        // Update subscription metadata
        await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
          $set: {
            status: SubscriptionStatus.ACTIVE, // Keep active for recurring payments
            last_payment_attempt: new Date(),
            metadata: {
              ...subscription.metadata,
              lastRecurringAttempt: {
                recurringId,
                invoiceId: String(invoice._id),
                attemptedAt: new Date(),
              },
            },
          },
        });

        this.logger.log(`Recurring payment setup verified for subscription ${subscription._id}`);

        return {
          success: true,
          invoiceId: String(invoice._id),
        };
      } else {
        const error = `Recurring payment ${recurringId} is not active or not found`;
        await this.handleFailedPayment(subscription, invoice, error);

        return {
          success: false,
          error,
        };
      }
    } catch (error) {
      this.logger.error(
        `Recurring payment processing failed for subscription ${subscription._id}:`,
        error
      );
      await this.handleFailedPayment(
        subscription,
        invoice,
        error instanceof Error ? error.message : 'Unknown error'
      );

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Process regular payment (existing implementation)
   */
  private async processRegularPayment(
    subscription: VendorSubscriptionDocument,
    invoice: InvoiceDocument,
    plan: SubscriptionPlanDocument
  ): Promise<{ success: boolean; error?: string; invoiceId?: string; paymentId?: string }> {
    try {
      this.logger.log(`Processing regular payment for subscription ${subscription._id}`);

      // Create payment through MyFatoorah
      const paymentResult = await this.myFatoorahService.executePayment({
        amount: invoice.amount_total,
        currency: plan.currency,
        paymentMethodId: subscription.payment_method_id
          ? parseInt(subscription.payment_method_id)
          : 0,
        customerId: subscription.vendor_id,
        metadata: {
          subscriptionId: String(subscription._id),
          invoiceId: String(invoice._id),
          billingPeriodStart: invoice.billing_period_start.toISOString(),
          billingPeriodEnd: invoice.billing_period_end.toISOString(),
          subscriptionType: 'recurring_billing',
        },
        userDefinedField: `BILLING_${subscription._id}_${invoice.invoice_number}`,
      });

      // Update invoice with MyFatoorah details
      await this.invoicesService.updateInvoiceStatus(String(invoice._id), InvoiceStatus.OPEN, {
        myfatoorahInvoiceId: paymentResult.invoiceId,
        myfatoorahPaymentId: paymentResult.paymentId,
      });

      // Store checkout URL in subscription for vendor access
      await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
        $set: {
          status: SubscriptionStatus.PAST_DUE,
          pending_payment_url: paymentResult.redirectUrl,
          pending_payment_invoice_id: paymentResult.invoiceId,
          pending_payment_created_at: new Date(),
        },
      });

      this.logger.log(`Regular payment initiated for subscription ${subscription._id}`);

      return {
        success: true,
        invoiceId: paymentResult.invoiceId,
        paymentId: paymentResult.paymentId,
      };
    } catch (error) {
      this.logger.error(`Regular payment failed for subscription ${subscription._id}:`, error);
      await this.handleFailedPayment(
        subscription,
        invoice,
        error instanceof Error ? error.message : 'Unknown error'
      );

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Update subscription after successful payment
   */
  private async updateSubscriptionAfterSuccessfulPayment(
    subscription: VendorSubscriptionDocument,
    invoice: InvoiceDocument
  ): Promise<void> {
    const now = new Date();
    let periodEnd: Date;

    // Calculate next billing period
    if (subscription.billing_cycle === BillingCycle.MONTHLY) {
      periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
    } else {
      periodEnd = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
    }

    const updateData = {
      status: SubscriptionStatus.ACTIVE,
      current_period_start: invoice.billing_period_start,
      current_period_end: invoice.billing_period_end,
      next_billing_date: periodEnd,
      last_payment_attempt: now,
      failed_payment_count: 0,
      grace_period_end: null,
      // Clear pending payment fields
      pending_payment_url: null,
      pending_payment_invoice_id: null,
      pending_payment_created_at: null,
    };

    await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
      $set: updateData,
      $unset: {
        grace_period_end: 1,
        pending_payment_url: 1,
        pending_payment_invoice_id: 1,
        pending_payment_created_at: 1,
      },
    });

    this.logger.log(`Subscription ${subscription._id} updated after successful payment`);
  }

  /**
   * Handle failed payment
   */
  private async handleFailedPayment(
    subscription: VendorSubscriptionDocument,
    invoice: InvoiceDocument,
    error: string
  ): Promise<void> {
    const failedCount = (subscription.failed_payment_count || 0) + 1;
    const gracePeriodEnd = new Date();
    gracePeriodEnd.setDate(gracePeriodEnd.getDate() + 7); // 7 days grace period

    await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
      $set: {
        status: SubscriptionStatus.PAST_DUE,
        failed_payment_count: failedCount,
        last_payment_attempt: new Date(),
        grace_period_end: gracePeriodEnd,
      },
    });

    // Update invoice status
    await this.invoicesService.updateInvoiceStatus(String(invoice._id), InvoiceStatus.OPEN);

    this.logger.warn(`Payment failed for subscription ${subscription._id}: ${error}`);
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
   * Get enhanced billing statistics
   */
  async getEnhancedBillingStatistics(): Promise<{
    totalSubscriptions: number;
    activeSubscriptions: number;
    pastDueSubscriptions: number;
    tokenizedPaymentSubscriptions: number;
    recurringPaymentSubscriptions: number;
    regularPaymentSubscriptions: number;
    subscriptionsDueForBilling: number;
  }> {
    const [
      totalSubscriptions,
      activeSubscriptions,
      pastDueSubscriptions,
      tokenizedPaymentSubscriptions,
      recurringPaymentSubscriptions,
      subscriptionsDue,
    ] = await Promise.all([
      this.subscriptionModel.countDocuments(),
      this.subscriptionModel.countDocuments({ status: SubscriptionStatus.ACTIVE }),
      this.subscriptionModel.countDocuments({ status: SubscriptionStatus.PAST_DUE }),
      this.subscriptionModel.countDocuments({
        'metadata.billingStrategy': 'tokenized',
        status: { $in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING] },
      }),
      this.subscriptionModel.countDocuments({
        'metadata.recurringPayment.recurringId': { $exists: true },
        status: { $in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING] },
      }),
      this.getSubscriptionsDueForBilling(),
    ]);

    const regularPaymentSubscriptions =
      activeSubscriptions - tokenizedPaymentSubscriptions - recurringPaymentSubscriptions;

    return {
      totalSubscriptions,
      activeSubscriptions,
      pastDueSubscriptions,
      tokenizedPaymentSubscriptions,
      recurringPaymentSubscriptions,
      regularPaymentSubscriptions: Math.max(0, regularPaymentSubscriptions),
      subscriptionsDueForBilling: subscriptionsDue.length,
    };
  }

  /**
   * Verify and update payment statuses using MyFatoorah API polling
   */
  async verifyPaymentStatusesWithPolling(): Promise<{
    totalChecked: number;
    statusUpdated: number;
    noChangeRequired: number;
    errors: Array<{
      subscriptionId: string;
      error: string;
    }>;
  }> {
    this.logger.log('Starting payment status verification with MyFatoorah API polling');

    try {
      const result = await this.pollingService.pollPendingPayments();

      this.logger.log(
        `Payment status verification completed: ${result.statusUpdated}/${result.totalChecked} updated`
      );

      return {
        totalChecked: result.totalChecked,
        statusUpdated: result.statusUpdated,
        noChangeRequired: result.noChangeRequired,
        errors: result.errors,
      };
    } catch (error) {
      this.logger.error('Payment status verification failed:', error);
      throw error;
    }
  }

  /**
   * Enhanced billing with payment verification
   */
  async processEnhancedBillingWithVerification(): Promise<
    EnhancedBillingResult & {
      verificationResult: {
        totalChecked: number;
        statusUpdated: number;
        noChangeRequired: number;
      };
    }
  > {
    this.logger.log('Starting enhanced billing with payment verification');

    // First, verify existing payment statuses
    const verificationResult = await this.verifyPaymentStatusesWithPolling();

    // Then process new billing
    const billingResult = await this.processEnhancedDailyBilling();

    return {
      ...billingResult,
      verificationResult: {
        totalChecked: verificationResult.totalChecked,
        statusUpdated: verificationResult.statusUpdated,
        noChangeRequired: verificationResult.noChangeRequired,
      },
    };
  }
}
