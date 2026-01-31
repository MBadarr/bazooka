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
  SubscriptionAuditLog,
  SubscriptionAuditLogDocument,
} from '../schemas';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import { InvoiceStatus } from '../enums/invoice-status.enum';
import { BillingCycle } from '../enums/billing-cycle.enum';
import { AuditAction } from '../enums/audit-action.enum';

export interface PaymentStatusUpdate {
  subscriptionId: string;
  invoiceId?: string;
  paymentId?: string;
  paymentStatus: 'success' | 'failed' | 'pending' | 'cancelled' | 'refunded';
  amount?: number;
  currency?: string;
  paymentMethod?: string;
  transactionId?: string;
  failureReason?: string;
  metadata?: Record<string, unknown>;
}

export interface SubscriptionStatusUpdateResult {
  success: boolean;
  previousStatus: SubscriptionStatus;
  newStatus: SubscriptionStatus;
  updatedFields: string[];
  nextBillingDate?: Date;
  gracePeriodEnd?: Date;
  message: string;
}

@Injectable()
export class SubscriptionStatusManagerService {
  private readonly logger = new Logger(SubscriptionStatusManagerService.name);

  constructor(
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>,
    @InjectModel(SubscriptionPlan.name)
    private planModel: Model<SubscriptionPlanDocument>,
    @InjectModel(Invoice.name)
    private invoiceModel: Model<InvoiceDocument>,
    @InjectModel(SubscriptionAuditLog.name)
    private auditLogModel: Model<SubscriptionAuditLogDocument>
  ) {}

  /**
   * Get system user ID for performed_by field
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
      this.logger.warn(
        'No admin user found for status management operations, using generated ObjectId'
      );
      return new Types.ObjectId().toString();
    } catch (error) {
      this.logger.error('Failed to get system user:', error);
      // Last resort: create a new ObjectId (not ideal but prevents crashes)
      return new Types.ObjectId().toString();
    }
  }

  /**
   * Handle payment status update and update subscription accordingly
   */
  async handlePaymentStatusUpdate(
    paymentUpdate: PaymentStatusUpdate
  ): Promise<SubscriptionStatusUpdateResult> {
    this.logger.log(
      `Processing payment status update for subscription ${paymentUpdate.subscriptionId}: ${paymentUpdate.paymentStatus}`
    );

    const subscription = await this.subscriptionModel
      .findById(paymentUpdate.subscriptionId)
      .populate('plan_id')
      .exec();

    if (!subscription) {
      throw new Error(`Subscription ${paymentUpdate.subscriptionId} not found`);
    }

    switch (paymentUpdate.paymentStatus) {
      case 'success':
        return await this.handleSuccessfulPayment(subscription, paymentUpdate);

      case 'failed':
        return await this.handleFailedPayment(subscription, paymentUpdate);

      case 'pending':
        return await this.handlePendingPayment(subscription, paymentUpdate);

      case 'cancelled':
        return await this.handleCancelledPayment(subscription, paymentUpdate);

      case 'refunded':
        return await this.handleRefundedPayment(subscription, paymentUpdate);

      default:
        throw new Error(`Unknown payment status: ${paymentUpdate.paymentStatus}`);
    }
  }

  /**
   * Handle successful payment
   */
  private async handleSuccessfulPayment(
    subscription: VendorSubscriptionDocument,
    paymentUpdate: PaymentStatusUpdate
  ): Promise<SubscriptionStatusUpdateResult> {
    const previousStatus = subscription.status as SubscriptionStatus;
    const now = new Date();

    // Calculate next billing period
    let nextBillingDate: Date;
    let currentPeriodEnd: Date;

    if (subscription.billing_cycle === BillingCycle.MONTHLY) {
      nextBillingDate = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
      currentPeriodEnd = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
    } else {
      nextBillingDate = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
      currentPeriodEnd = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
    }

    // Update subscription to active status
    const updateData = {
      status: SubscriptionStatus.ACTIVE,
      current_period_start: now,
      current_period_end: currentPeriodEnd,
      next_billing_date: nextBillingDate,
      last_payment_attempt: now,
      failed_payment_count: 0,
      grace_period_end: null,
      // Clear pending payment fields
      pending_payment_url: null,
      pending_payment_invoice_id: null,
      pending_payment_created_at: null,
      // Update metadata with payment info
      metadata: {
        ...subscription.metadata,
        lastSuccessfulPayment: {
          paymentId: paymentUpdate.paymentId,
          invoiceId: paymentUpdate.invoiceId,
          amount: paymentUpdate.amount,
          currency: paymentUpdate.currency,
          paymentMethod: paymentUpdate.paymentMethod,
          transactionId: paymentUpdate.transactionId,
          paidAt: now,
        },
      },
    };

    await this.subscriptionModel.findByIdAndUpdate(String(subscription._id), {
      $set: updateData,
      $unset: {
        grace_period_end: 1,
        pending_payment_url: 1,
        pending_payment_invoice_id: 1,
        pending_payment_created_at: 1,
      },
    });

    // Update invoice status if provided
    if (paymentUpdate.invoiceId) {
      await this.updateInvoiceStatus(paymentUpdate.invoiceId, InvoiceStatus.PAID, {
        paidAt: now,
        paymentId: paymentUpdate.paymentId,
        transactionId: paymentUpdate.transactionId,
      });
    }

    // Create audit log
    await this.createAuditLog(
      String(subscription._id),
      AuditAction.PAYMENT_SUCCEEDED,
      `Payment successful: ${paymentUpdate.paymentMethod || 'Unknown method'}`,
      await this.getSystemUserId(),
      {
        previousStatus,
        newStatus: SubscriptionStatus.ACTIVE,
        paymentId: paymentUpdate.paymentId,
        amount: paymentUpdate.amount,
      }
    );

    this.logger.log(`Subscription ${subscription._id} activated after successful payment`);

    return {
      success: true,
      previousStatus,
      newStatus: SubscriptionStatus.ACTIVE,
      updatedFields: [
        'status',
        'current_period_start',
        'current_period_end',
        'next_billing_date',
        'failed_payment_count',
      ],
      nextBillingDate,
      message: 'Subscription activated after successful payment',
    };
  }

  /**
   * Handle failed payment
   */
  private async handleFailedPayment(
    subscription: VendorSubscriptionDocument,
    paymentUpdate: PaymentStatusUpdate
  ): Promise<SubscriptionStatusUpdateResult> {
    const previousStatus = subscription.status as SubscriptionStatus;
    const failedCount = (subscription.failed_payment_count || 0) + 1;
    const now = new Date();

    // Calculate grace period (7 days from now)
    const gracePeriodEnd = new Date();
    gracePeriodEnd.setDate(gracePeriodEnd.getDate() + 7);

    // Determine new status based on failed payment count and current status
    let newStatus: SubscriptionStatus;

    if (failedCount >= 3) {
      // After 3 failed attempts, suspend the subscription
      newStatus = SubscriptionStatus.EXPIRED;
    } else {
      // Set to past due for retry attempts
      newStatus = SubscriptionStatus.PAST_DUE;
    }

    const updateData = {
      status: newStatus,
      failed_payment_count: failedCount,
      last_payment_attempt: now,
      grace_period_end: newStatus === SubscriptionStatus.PAST_DUE ? gracePeriodEnd : null,
      metadata: {
        ...subscription.metadata,
        lastFailedPayment: {
          paymentId: paymentUpdate.paymentId,
          invoiceId: paymentUpdate.invoiceId,
          failureReason: paymentUpdate.failureReason,
          failedAt: now,
          attemptNumber: failedCount,
        },
      },
    };

    await this.subscriptionModel.findByIdAndUpdate(String(subscription._id), {
      $set: updateData,
    });

    // Update invoice status if provided
    if (paymentUpdate.invoiceId) {
      await this.updateInvoiceStatus(paymentUpdate.invoiceId, InvoiceStatus.OPEN, {
        paymentFailureReason: paymentUpdate.failureReason,
        lastPaymentAttempt: now,
      });
    }

    // Create audit log
    await this.createAuditLog(
      String(subscription._id),
      AuditAction.PAYMENT_FAILED,
      `Payment failed (attempt ${failedCount}): ${paymentUpdate.failureReason || 'Unknown reason'}`,
      'system',
      {
        previousStatus,
        newStatus,
        failedCount,
        failureReason: paymentUpdate.failureReason,
      }
    );

    this.logger.warn(
      `Subscription ${subscription._id} payment failed (attempt ${failedCount}): ${paymentUpdate.failureReason}`
    );

    return {
      success: true,
      previousStatus,
      newStatus,
      updatedFields: ['status', 'failed_payment_count', 'last_payment_attempt', 'grace_period_end'],
      gracePeriodEnd: newStatus === SubscriptionStatus.PAST_DUE ? gracePeriodEnd : undefined,
      message: `Payment failed (attempt ${failedCount}). ${
        newStatus === SubscriptionStatus.PAST_DUE
          ? 'Subscription in grace period.'
          : 'Subscription suspended.'
      }`,
    };
  }

  /**
   * Handle pending payment
   */
  private async handlePendingPayment(
    subscription: VendorSubscriptionDocument,
    paymentUpdate: PaymentStatusUpdate
  ): Promise<SubscriptionStatusUpdateResult> {
    const previousStatus = subscription.status as SubscriptionStatus;
    const now = new Date();

    // Keep current status but update payment tracking
    const updateData = {
      last_payment_attempt: now,
      metadata: {
        ...subscription.metadata,
        pendingPayment: {
          paymentId: paymentUpdate.paymentId,
          invoiceId: paymentUpdate.invoiceId,
          amount: paymentUpdate.amount,
          currency: paymentUpdate.currency,
          pendingSince: now,
        },
      },
    };

    await this.subscriptionModel.findByIdAndUpdate(String(subscription._id), {
      $set: updateData,
    });

    // Update invoice status if provided
    if (paymentUpdate.invoiceId) {
      await this.updateInvoiceStatus(paymentUpdate.invoiceId, InvoiceStatus.OPEN, {
        paymentPending: true,
        lastPaymentAttempt: now,
      });
    }

    // Create audit log
    await this.createAuditLog(
      String(subscription._id),
      AuditAction.PAYMENT_FAILED,
      `Payment pending: ${paymentUpdate.paymentMethod || 'Unknown method'}`,
      await this.getSystemUserId(),
      {
        paymentId: paymentUpdate.paymentId,
        amount: paymentUpdate.amount,
      }
    );

    this.logger.log(`Subscription ${subscription._id} payment is pending`);

    return {
      success: true,
      previousStatus,
      newStatus: previousStatus, // Status remains the same for pending
      updatedFields: ['last_payment_attempt', 'metadata'],
      message: 'Payment is pending processing',
    };
  }

  /**
   * Handle cancelled payment
   */
  private async handleCancelledPayment(
    subscription: VendorSubscriptionDocument,
    paymentUpdate: PaymentStatusUpdate
  ): Promise<SubscriptionStatusUpdateResult> {
    const previousStatus = subscription.status as SubscriptionStatus;
    const now = new Date();

    // Increment failed payment count for cancelled payments
    const failedCount = (subscription.failed_payment_count || 0) + 1;

    const updateData = {
      failed_payment_count: failedCount,
      last_payment_attempt: now,
      metadata: {
        ...subscription.metadata,
        cancelledPayment: {
          paymentId: paymentUpdate.paymentId,
          invoiceId: paymentUpdate.invoiceId,
          cancelledAt: now,
          reason: paymentUpdate.failureReason || 'Payment cancelled by user',
        },
      },
    };

    await this.subscriptionModel.findByIdAndUpdate(String(subscription._id), {
      $set: updateData,
    });

    // Update invoice status if provided
    if (paymentUpdate.invoiceId) {
      await this.updateInvoiceStatus(paymentUpdate.invoiceId, InvoiceStatus.OPEN, {
        paymentCancelled: true,
        cancellationReason: paymentUpdate.failureReason,
        lastPaymentAttempt: now,
      });
    }

    // Create audit log
    await this.createAuditLog(
      String(subscription._id),
      AuditAction.PAYMENT_CANCELLED,
      `Payment cancelled: ${paymentUpdate.failureReason || 'User cancelled'}`,
      'system',
      {
        paymentId: paymentUpdate.paymentId,
        reason: paymentUpdate.failureReason,
      }
    );

    this.logger.log(`Subscription ${subscription._id} payment was cancelled`);

    return {
      success: true,
      previousStatus,
      newStatus: previousStatus, // Status remains the same for cancelled payment
      updatedFields: ['failed_payment_count', 'last_payment_attempt', 'metadata'],
      message: 'Payment was cancelled',
    };
  }

  /**
   * Handle refunded payment
   */
  private async handleRefundedPayment(
    subscription: VendorSubscriptionDocument,
    paymentUpdate: PaymentStatusUpdate
  ): Promise<SubscriptionStatusUpdateResult> {
    const previousStatus = subscription.status as SubscriptionStatus;
    const now = new Date();

    // For refunds, we might need to adjust the subscription status
    // depending on business rules (e.g., partial vs full refund)
    let newStatus = previousStatus;

    // If it's a full refund and subscription is active, consider suspending
    if (previousStatus === SubscriptionStatus.ACTIVE && paymentUpdate.amount) {
      // Business logic: full refund might require manual review
      newStatus = SubscriptionStatus.PAST_DUE;
    }

    const updateData = {
      status: newStatus,
      metadata: {
        ...subscription.metadata,
        refundedPayment: {
          paymentId: paymentUpdate.paymentId,
          invoiceId: paymentUpdate.invoiceId,
          refundAmount: paymentUpdate.amount,
          currency: paymentUpdate.currency,
          refundedAt: now,
          reason: paymentUpdate.failureReason || 'Payment refunded',
        },
      },
    };

    await this.subscriptionModel.findByIdAndUpdate(String(subscription._id), {
      $set: updateData,
    });

    // Update invoice status if provided
    if (paymentUpdate.invoiceId) {
      await this.updateInvoiceStatus(paymentUpdate.invoiceId, InvoiceStatus.OPEN, {
        refundAmount: paymentUpdate.amount,
        refundedAt: now,
        refundReason: paymentUpdate.failureReason,
      });
    }

    // Create audit log
    await this.createAuditLog(
      String(subscription._id),
      AuditAction.PAYMENT_REFUNDED,
      `Payment refunded: ${paymentUpdate.amount} ${paymentUpdate.currency}`,
      'system',
      {
        previousStatus,
        newStatus,
        paymentId: paymentUpdate.paymentId,
        refundAmount: paymentUpdate.amount,
        reason: paymentUpdate.failureReason,
      }
    );

    this.logger.log(
      `Subscription ${subscription._id} payment was refunded: ${paymentUpdate.amount} ${paymentUpdate.currency}`
    );

    return {
      success: true,
      previousStatus,
      newStatus,
      updatedFields: ['status', 'metadata'],
      message: `Payment refunded: ${paymentUpdate.amount} ${paymentUpdate.currency}`,
    };
  }

  /**
   * Update invoice status
   */
  private async updateInvoiceStatus(
    invoiceId: string,
    status: InvoiceStatus,
    additionalData: Record<string, unknown> = {}
  ): Promise<void> {
    try {
      // Check if invoiceId is a valid MongoDB ObjectId
      if (Types.ObjectId.isValid(invoiceId)) {
        // Use MongoDB ObjectId to find invoice
        await this.invoiceModel.findByIdAndUpdate(invoiceId, {
          $set: {
            status,
            ...additionalData,
            updatedAt: new Date(),
          },
        });
      } else {
        // Assume it's a MyFatoorah invoice ID and find by that field
        await this.invoiceModel.findOneAndUpdate(
          { myfatoorah_invoice_id: invoiceId },
          {
            $set: {
              status,
              ...additionalData,
              updatedAt: new Date(),
            },
          }
        );
      }
    } catch (error) {
      this.logger.error(`Failed to update invoice status for ID ${invoiceId}:`, error);
      // Don't throw error to prevent breaking the payment flow
    }
  }

  /**
   * Create audit log entry
   */
  private async createAuditLog(
    subscriptionId: string,
    action: AuditAction,
    description: string,
    performedBy: string,
    metadata: Record<string, unknown> = {}
  ): Promise<void> {
    // Find the subscription to get vendor_id
    const subscription = await this.subscriptionModel.findById(subscriptionId).exec();

    await this.auditLogModel.create({
      subscription_id: subscriptionId,
      vendor_id: subscription?.vendor_id || performedBy,
      action,
      description,
      performed_by: performedBy,
      source: 'system',
      metadata,
      success: true,
    });
  }

  /**
   * Get subscription status summary
   */
  async getSubscriptionStatusSummary(subscriptionId: string): Promise<{
    currentStatus: SubscriptionStatus;
    paymentHistory: Array<{
      date: Date;
      status: string;
      amount?: number;
      method?: string;
    }>;
    nextAction: string;
    gracePeriodEnd?: Date;
    nextBillingDate?: Date;
  }> {
    const subscription = await this.subscriptionModel.findById(subscriptionId).exec();
    if (!subscription) {
      throw new Error(`Subscription ${subscriptionId} not found`);
    }

    // Get recent audit logs for payment history
    const auditLogs = await this.auditLogModel
      .find({
        subscription_id: subscriptionId,
        action: {
          $in: [
            AuditAction.PAYMENT_SUCCEEDED,
            AuditAction.PAYMENT_FAILED,
            AuditAction.INVOICE_REFUNDED,
          ],
        },
      })
      .sort({ timestamp: -1 })
      .limit(10)
      .exec();

    const paymentHistory = auditLogs.map((log) => ({
      date: log.createdAt || new Date(),
      status: log.action,
      amount: log.metadata?.amount as number,
      method: log.metadata?.paymentMethod as string,
    }));

    // Determine next action based on current status
    let nextAction = 'No action required';
    if (subscription.status === SubscriptionStatus.PAST_DUE) {
      nextAction = 'Payment retry required';
    } else if (subscription.status === SubscriptionStatus.EXPIRED) {
      nextAction = 'Subscription reactivation required';
    } else if (subscription.status === SubscriptionStatus.TRIALING) {
      nextAction = 'Trial conversion pending';
    }

    return {
      currentStatus: subscription.status as SubscriptionStatus,
      paymentHistory,
      nextAction,
      gracePeriodEnd: subscription.grace_period_end,
      nextBillingDate: subscription.next_billing_date,
    };
  }

  /**
   * Bulk update subscription statuses based on payment results
   */
  async bulkUpdateSubscriptionStatuses(paymentUpdates: PaymentStatusUpdate[]): Promise<{
    processed: number;
    successful: number;
    failed: number;
    errors: Array<{ subscriptionId: string; error: string }>;
  }> {
    const result = {
      processed: paymentUpdates.length,
      successful: 0,
      failed: 0,
      errors: [] as Array<{ subscriptionId: string; error: string }>,
    };

    for (const update of paymentUpdates) {
      try {
        await this.handlePaymentStatusUpdate(update);
        result.successful++;
      } catch (error) {
        result.failed++;
        result.errors.push({
          subscriptionId: update.subscriptionId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        this.logger.error(`Failed to update subscription ${update.subscriptionId}:`, error);
      }
    }

    this.logger.log(
      `Bulk status update completed: ${result.successful}/${result.processed} successful`
    );
    return result;
  }
}
