import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  VendorSubscription,
  VendorSubscriptionDocument,
  SubscriptionPlan,
  SubscriptionPlanDocument,
} from '../schemas';
import { MyFatoorahService } from '../../payments/myfatoorah.service';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import { BillingCycle } from '../enums/billing-cycle.enum';

export interface PaymentVerificationResult {
  isValid: boolean;
  status: string;
  amount: number;
  currency: string;
  invoiceId: string;
  paymentId?: string;
  customerReference: string;
  lastUpdated: Date;
  discrepancies: string[];
}

export interface SubscriptionUpdateResult {
  subscriptionId: string;
  previousStatus: string;
  newStatus: string;
  updatedFields: string[];
  featuresEnabled: string[];
  success: boolean;
  error?: string;
}

@Injectable()
export class PaymentVerificationService {
  private readonly logger = new Logger(PaymentVerificationService.name);

  constructor(
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>,
    @InjectModel(SubscriptionPlan.name)
    private planModel: Model<SubscriptionPlanDocument>,
    private readonly myFatoorahService: MyFatoorahService
  ) {}

  /**
   * Verify payment status with MyFatoorah and ensure consistency
   * This method is idempotent and safe to run multiple times
   */
  async verifyAndUpdatePayment(
    invoiceId: string,
    paymentId?: string
  ): Promise<PaymentVerificationResult> {
    try {
      this.logger.log(`Verifying payment: invoiceId=${invoiceId}, paymentId=${paymentId}`);

      // Get payment status from MyFatoorah
      const paymentStatus = await this.myFatoorahService.getPaymentStatus({
        invoiceId,
        paymentId,
      });

      if (!paymentStatus.IsSuccess) {
        throw new Error(`MyFatoorah API error: ${paymentStatus.Message}`);
      }

      const data = paymentStatus.Data;
      const result: PaymentVerificationResult = {
        isValid: true,
        status: data.InvoiceStatus,
        amount: data.InvoiceValue,
        currency: data.InvoiceDisplayValue?.split(' ')[1] || 'KWD',
        invoiceId: data.InvoiceId,
        paymentId: data.InvoiceTransactions?.[0]?.PaymentId,
        customerReference: data.CustomerReference,
        lastUpdated: new Date(),
        discrepancies: [],
      };

      // Find related subscription
      const subscription = await this.subscriptionModel
        .findOne({
          $or: [
            { vendor_id: data.CustomerReference },
            { myfatoorah_subscription_id: invoiceId },
            { pending_payment_invoice_id: invoiceId },
          ],
        })
        .populate('plan_id')
        .exec();

      if (!subscription) {
        result.discrepancies.push('No matching subscription found');
        this.logger.warn(`No subscription found for invoice ${invoiceId}`);
        return result;
      }

      // Verify payment consistency
      await this.validatePaymentConsistency(subscription, result);

      // Update subscription if payment is successful
      if (data.InvoiceStatus === 'Paid') {
        await this.updateSubscriptionOnSuccessfulPayment(subscription, result);
      }

      this.logger.log(`Payment verification completed for ${invoiceId}: ${data.InvoiceStatus}`);
      return result;
    } catch (error) {
      this.logger.error(`Payment verification failed for ${invoiceId}:`, error);
      return {
        isValid: false,
        status: 'error',
        amount: 0,
        currency: 'KWD',
        invoiceId,
        paymentId,
        customerReference: '',
        lastUpdated: new Date(),
        discrepancies: [error instanceof Error ? error.message : 'Unknown error'],
      };
    }
  }

  /**
   * Update subscription on successful payment (idempotent)
   */
  private async updateSubscriptionOnSuccessfulPayment(
    subscription: VendorSubscriptionDocument,
    paymentResult: PaymentVerificationResult
  ): Promise<SubscriptionUpdateResult> {
    const subscriptionId = (subscription._id as Types.ObjectId).toString();
    const previousStatus = subscription.status;
    const updatedFields: string[] = [];
    const featuresEnabled: string[] = [];

    try {
      // Prepare update data
      const updateData: Record<string, unknown> = {
        last_payment_attempt: new Date(),
        failed_payment_count: 0,
      };

      // Clear pending payment fields (idempotent)
      if (subscription.pending_payment_url) {
        updateData.pending_payment_url = null;
        updateData.pending_payment_invoice_id = null;
        updateData.pending_payment_created_at = null;
        updatedFields.push('pending_payment_cleared');
      }

      // Update subscription status
      const newStatus = SubscriptionStatus.ACTIVE;
      if (subscription.status !== SubscriptionStatus.ACTIVE) {
        updateData.status = newStatus;
        updatedFields.push('status');
      }

      // Update billing period for successful payment
      const now = new Date();
      let periodEnd: Date;

      if (subscription.billing_cycle === BillingCycle.MONTHLY) {
        periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
      } else {
        periodEnd = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
      }

      // Only update billing dates if they're different (idempotent)
      if (!subscription.current_period_start || subscription.current_period_start < now) {
        updateData.current_period_start = now;
        updateData.current_period_end = periodEnd;
        updateData.next_billing_date = periodEnd;
        updatedFields.push('billing_period');
      }

      // Calculate next billing amount
      const plan = (subscription as any).plan_id as SubscriptionPlanDocument;
      const nextAmount =
        subscription.billing_cycle === BillingCycle.MONTHLY
          ? plan.monthly_price
          : plan.yearly_price;

      if (subscription.next_billing_amount !== nextAmount) {
        updateData.next_billing_amount = nextAmount;
        updatedFields.push('next_billing_amount');
      }

      // Update subscription (idempotent)
      if (updatedFields.length > 0) {
        await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
          $set: updateData,
        });
      }

      // Enable plan features
      featuresEnabled.push(...this.getEnabledFeatures(plan));

      this.logger.log(
        `Subscription ${subscriptionId} updated successfully: ${updatedFields.join(', ')}`
      );

      return {
        subscriptionId,
        previousStatus,
        newStatus: newStatus,
        updatedFields,
        featuresEnabled,
        success: true,
      };
    } catch (error) {
      this.logger.error(`Failed to update subscription ${subscriptionId}:`, error);
      return {
        subscriptionId,
        previousStatus,
        newStatus: previousStatus,
        updatedFields: [],
        featuresEnabled: [],
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Get enabled features for a subscription plan
   */
  private getEnabledFeatures(plan: SubscriptionPlanDocument): string[] {
    const features: string[] = [];

    if (plan.features) {
      // Extract feature names from plan features object
      Object.keys(plan.features).forEach((feature) => {
        if ((plan.features as any)[feature] === true) {
          features.push(feature);
        }
      });
    }

    return features;
  }

  /**
   * Validate payment consistency between local and MyFatoorah data
   */
  private async validatePaymentConsistency(
    subscription: VendorSubscriptionDocument,
    paymentResult: PaymentVerificationResult
  ): Promise<void> {
    const plan = (subscription as any).plan_id as SubscriptionPlanDocument;
    const expectedAmount =
      subscription.billing_cycle === BillingCycle.MONTHLY ? plan.monthly_price : plan.yearly_price;

    // Skip amount validation for free plans (amount = 0)
    // Free plans don't generate payment webhooks, but handle gracefully if one arrives
    if (expectedAmount === 0 && paymentResult.amount === 0) {
      return; // Free plan - no validation needed
    }

    // Check amount consistency for paid plans
    if (Math.abs(paymentResult.amount - expectedAmount) > 0.01) {
      paymentResult.discrepancies.push(
        `Amount mismatch: expected ${expectedAmount}, got ${paymentResult.amount}`
      );
    }

    // Check currency consistency
    if (paymentResult.currency !== plan.currency) {
      paymentResult.discrepancies.push(
        `Currency mismatch: expected ${plan.currency}, got ${paymentResult.currency}`
      );
    }

    // Check customer reference
    if (paymentResult.customerReference !== subscription.vendor_id) {
      paymentResult.discrepancies.push(
        `Customer reference mismatch: expected ${subscription.vendor_id}, got ${paymentResult.customerReference}`
      );
    }

    if (paymentResult.discrepancies.length > 0) {
      this.logger.warn(
        `Payment consistency issues for subscription ${
          subscription._id
        }: ${paymentResult.discrepancies.join(', ')}`
      );
    }
  }

  /**
   * Poll payment status for all pending payments
   */
  async pollPendingPayments(): Promise<{
    processed: number;
    successful: number;
    failed: number;
    errors: Array<{ subscriptionId: string; error: string }>;
  }> {
    const result = {
      processed: 0,
      successful: 0,
      failed: 0,
      errors: [] as Array<{ subscriptionId: string; error: string }>,
    };

    try {
      // Find all subscriptions with pending payments
      const pendingSubscriptions = await this.subscriptionModel
        .find({
          pending_payment_invoice_id: { $exists: true, $ne: null },
          status: SubscriptionStatus.PAST_DUE,
        })
        .populate('plan_id')
        .exec();

      this.logger.log(`Found ${pendingSubscriptions.length} subscriptions with pending payments`);

      for (const subscription of pendingSubscriptions) {
        try {
          result.processed++;

          const verificationResult = await this.verifyAndUpdatePayment(
            subscription.pending_payment_invoice_id!
          );

          if (verificationResult.isValid && verificationResult.status === 'Paid') {
            result.successful++;
          } else {
            result.failed++;
          }
        } catch (error) {
          result.failed++;
          result.errors.push({
            subscriptionId: (subscription._id as Types.ObjectId).toString(),
            error: error instanceof Error ? error.message : 'Unknown error',
          });
        }
      }

      this.logger.log(
        `Payment polling completed: ${result.successful}/${result.processed} successful`
      );

      return result;
    } catch (error) {
      this.logger.error('Payment polling failed:', error);
      throw error;
    }
  }

  /**
   * Verify webhook authenticity and process payment update
   */
  async processVerifiedWebhook(webhookData: Record<string, unknown>): Promise<boolean> {
    try {
      const data = (webhookData.Data as Record<string, unknown>) || webhookData;
      const invoiceId = data.InvoiceId as string;
      const invoiceStatus = data.InvoiceStatus as string;

      if (!invoiceId) {
        this.logger.warn('Webhook missing invoice ID');
        return false;
      }

      // Verify webhook data against MyFatoorah API (security measure)
      const verificationResult = await this.verifyAndUpdatePayment(invoiceId);

      // Check if webhook data matches API response
      if (verificationResult.status !== invoiceStatus) {
        this.logger.warn(
          `Webhook data mismatch: webhook=${invoiceStatus}, api=${verificationResult.status}`
        );
        // Trust API response over webhook
      }

      return verificationResult.isValid;
    } catch (error) {
      this.logger.error('Webhook processing failed:', error);
      return false;
    }
  }

  /**
   * Get payment verification statistics
   */
  async getVerificationStatistics(
    dateFrom?: Date,
    dateTo?: Date
  ): Promise<{
    totalVerifications: number;
    successfulVerifications: number;
    failedVerifications: number;
    discrepanciesFound: number;
    averageProcessingTime: number;
  }> {
    // This would typically query a verification log collection
    // For now, return basic statistics from subscriptions
    const matchStage: Record<string, unknown> = {};
    if (dateFrom || dateTo) {
      matchStage.updatedAt = {};
      if (dateFrom) (matchStage.updatedAt as Record<string, unknown>).$gte = dateFrom;
      if (dateTo) (matchStage.updatedAt as Record<string, unknown>).$lte = dateTo;
    }

    const stats = await this.subscriptionModel.aggregate([
      ...(Object.keys(matchStage).length > 0 ? [{ $match: matchStage }] : []),
      {
        $group: {
          _id: null,
          totalVerifications: { $sum: 1 },
          successfulVerifications: {
            $sum: { $cond: [{ $eq: ['$status', SubscriptionStatus.ACTIVE] }, 1, 0] },
          },
          failedVerifications: {
            $sum: { $cond: [{ $eq: ['$status', SubscriptionStatus.PAST_DUE] }, 1, 0] },
          },
        },
      },
    ]);

    const result = stats[0] || {
      totalVerifications: 0,
      successfulVerifications: 0,
      failedVerifications: 0,
    };

    return {
      ...result,
      discrepanciesFound: 0, // Would be tracked in verification logs
      averageProcessingTime: 0, // Would be calculated from verification logs
    };
  }
}
