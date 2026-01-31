import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Cron } from '@nestjs/schedule';
import axios, { AxiosInstance } from 'axios';
import {
  VendorSubscription,
  VendorSubscriptionDocument,
  Invoice,
  InvoiceDocument,
  SubscriptionAuditLog,
  SubscriptionAuditLogDocument,
} from '../schemas';
import { SubscriptionStatusManagerService } from './subscription-status-manager.service';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import { AuditAction } from '../enums/audit-action.enum';

export interface PaymentStatusCheckRequest {
  invoiceId?: string;
  paymentId?: string;
  customerReference?: string;
}

export interface MyFatoorahPaymentStatusResponse {
  IsSuccess: boolean;
  Message: string;
  ValidationErrors?: unknown[];
  Data: {
    InvoiceId: string;
    InvoiceStatus: string;
    InvoiceReference: string;
    CustomerReference: string;
    CreatedDate: string;
    ExpiryDate: string;
    InvoiceValue: number;
    Comments: string;
    CustomerName: string;
    CustomerMobile: string;
    CustomerEmail: string;
    UserDefinedField: string;
    InvoiceDisplayValue: string;
    DueDeposit: number;
    DepositStatus: string;
    InvoiceItems: unknown[];
    InvoiceTransactions: Array<{
      TransactionDate: string;
      PaymentGateway: string;
      ReferenceId: string;
      TrackId: string;
      TransactionId: string;
      PaymentId: string;
      AuthorizationId: string;
      TransactionStatus: string;
      TransactionValue: number;
      CustomerServiceCharge: number;
      DueValue: number;
      PaidCurrency: string;
      PaidCurrencyValue: number;
      IpAddress: string;
      Country: string;
      Currency: string;
      Error: string;
      CardNumber: string;
      ExpiryDate: string;
    }>;
  };
}

export interface PaymentPollingResult {
  totalChecked: number;
  statusUpdated: number;
  noChangeRequired: number;
  errors: Array<{
    subscriptionId: string;
    invoiceId?: string;
    error: string;
  }>;
  pollingDuration: number;
}

@Injectable()
export class PaymentStatusPollingService {
  private readonly logger = new Logger(PaymentStatusPollingService.name);
  private readonly api: AxiosInstance;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private isPolling = false;

  constructor(
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>,
    @InjectModel(Invoice.name)
    private invoiceModel: Model<InvoiceDocument>,
    @InjectModel(SubscriptionAuditLog.name)
    private auditLogModel: Model<SubscriptionAuditLogDocument>,
    private readonly statusManagerService: SubscriptionStatusManagerService
  ) {
    this.apiKey = process.env.MYFATOORAH_API_KEY || '';
    const defaultBaseUrl =
      process.env.NODE_ENV === 'production'
        ? 'https://api.myfatoorah.com'
        : 'https://apitest.myfatoorah.com';
    this.baseUrl = (process.env.MYFATOORAH_API_BASE_URL || defaultBaseUrl).replace(/\/$/, '');

    this.api = axios.create({
      baseURL: this.baseUrl,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    });
  }

  /**
   * Scheduled payment status polling - runs every 15 minutes
   * Checks payment status for subscriptions with pending payments
   */
  @Cron('*/15 * * * *', {
    name: 'payment-status-polling',
    timeZone: 'UTC',
  })
  async scheduledPaymentStatusPolling(): Promise<void> {
    if (this.isPolling) {
      this.logger.warn('Payment status polling already in progress, skipping this run');
      return;
    }

    this.logger.log('Starting scheduled payment status polling');

    try {
      const result = await this.pollPendingPayments();

      this.logger.log(
        `Payment status polling completed: ${result.statusUpdated}/${result.totalChecked} updated in ${result.pollingDuration}ms`
      );

      if (result.errors.length > 0) {
        this.logger.warn(`Payment polling had ${result.errors.length} errors:`, result.errors);
      }
    } catch (error) {
      this.logger.error('Scheduled payment status polling failed:', error);
    }
  }

  /**
   * Poll payment status for all pending payments
   */
  async pollPendingPayments(): Promise<PaymentPollingResult> {
    const startTime = Date.now();
    this.isPolling = true;

    const result: PaymentPollingResult = {
      totalChecked: 0,
      statusUpdated: 0,
      noChangeRequired: 0,
      errors: [],
      pollingDuration: 0,
    };

    try {
      // Get subscriptions with pending payments
      const pendingSubscriptions = await this.getPendingPaymentSubscriptions();
      result.totalChecked = pendingSubscriptions.length;

      this.logger.log(`Found ${pendingSubscriptions.length} subscriptions with pending payments`);

      // Process each subscription
      for (const subscription of pendingSubscriptions) {
        try {
          const statusChanged = await this.checkAndUpdateSubscriptionPaymentStatus(subscription);

          if (statusChanged) {
            result.statusUpdated++;
          } else {
            result.noChangeRequired++;
          }
        } catch (error) {
          result.errors.push({
            subscriptionId: String(subscription._id),
            invoiceId: subscription.pending_payment_invoice_id,
            error: error instanceof Error ? error.message : 'Unknown error',
          });
          this.logger.error(
            `Failed to check payment status for subscription ${subscription._id}:`,
            error
          );
        }
      }

      result.pollingDuration = Date.now() - startTime;
      return result;
    } finally {
      this.isPolling = false;
    }
  }

  /**
   * Check payment status for a specific subscription and update if needed
   */
  async checkAndUpdateSubscriptionPaymentStatus(
    subscription: VendorSubscriptionDocument
  ): Promise<boolean> {
    // Skip if no pending payment
    if (!subscription.pending_payment_invoice_id) {
      return false;
    }

    try {
      // Get payment status from MyFatoorah
      const paymentStatus = await this.getPaymentStatus({
        invoiceId: subscription.pending_payment_invoice_id,
        customerReference: subscription.vendor_id,
      });

      if (!paymentStatus.IsSuccess) {
        throw new Error(`MyFatoorah API error: ${paymentStatus.Message}`);
      }

      const invoiceData = paymentStatus.Data;
      const currentStatus = invoiceData.InvoiceStatus;

      // Check if status has changed from what we expect
      const shouldUpdate = await this.shouldUpdateSubscriptionStatus(subscription, currentStatus);

      if (shouldUpdate) {
        await this.processPaymentStatusUpdate(subscription, invoiceData);

        this.logger.log(
          `Updated subscription ${subscription._id} based on payment status: ${currentStatus}`
        );

        return true;
      }

      return false;
    } catch (error) {
      this.logger.error(
        `Failed to check payment status for subscription ${subscription._id}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get payment status from MyFatoorah API
   */
  async getPaymentStatus(
    request: PaymentStatusCheckRequest
  ): Promise<MyFatoorahPaymentStatusResponse> {
    try {
      const payload: Record<string, string> = {};

      if (request.invoiceId) {
        payload.Key = request.invoiceId;
        payload.KeyType = 'InvoiceId';
      } else if (request.paymentId) {
        payload.Key = request.paymentId;
        payload.KeyType = 'PaymentId';
      } else {
        throw new Error('Either invoiceId or paymentId is required');
      }

      this.logger.debug(`Checking payment status for ${payload.KeyType}: ${payload.Key}`);

      const response = await this.api.post('/v2/getPaymentStatus', payload);

      return response.data as MyFatoorahPaymentStatusResponse;
    } catch (error) {
      this.logger.error('Failed to get payment status from MyFatoorah:', error);
      throw error;
    }
  }

  /**
   * Process payment status update based on MyFatoorah response
   */
  private async processPaymentStatusUpdate(
    subscription: VendorSubscriptionDocument,
    invoiceData: MyFatoorahPaymentStatusResponse['Data']
  ): Promise<void> {
    const invoiceStatus = invoiceData.InvoiceStatus;
    const transaction = invoiceData.InvoiceTransactions?.[0];

    // Map MyFatoorah status to our payment status
    let paymentStatus: 'success' | 'failed' | 'pending' | 'cancelled' | 'refunded';
    let failureReason: string | undefined;

    switch (invoiceStatus) {
      case 'Paid':
        paymentStatus = 'success';
        break;
      case 'Failed':
        paymentStatus = 'failed';
        failureReason = invoiceData.Comments || transaction?.Error || 'Payment failed';
        break;
      case 'Canceled':
      case 'Cancelled':
        paymentStatus = 'cancelled';
        failureReason = invoiceData.Comments || 'Payment cancelled';
        break;
      case 'Refunded':
      case 'PartiallyRefunded':
        paymentStatus = 'refunded';
        break;
      case 'Pending':
      case 'InProgress':
        paymentStatus = 'pending';
        break;
      default:
        paymentStatus = 'pending';
        this.logger.warn(`Unknown invoice status: ${invoiceStatus}`);
    }

    // Use status manager to update subscription
    await this.statusManagerService.handlePaymentStatusUpdate({
      subscriptionId: String(subscription._id),
      invoiceId: subscription.pending_payment_invoice_id,
      paymentId: transaction?.PaymentId,
      paymentStatus,
      amount: invoiceData.InvoiceValue,
      currency: 'KWD', // Default currency
      paymentMethod: transaction?.PaymentGateway || 'Unknown',
      transactionId: transaction?.TransactionId,
      failureReason,
      metadata: {
        pollingSource: 'myfatoorah_api',
        invoiceReference: invoiceData.InvoiceReference,
        customerReference: invoiceData.CustomerReference,
        checkedAt: new Date(),
        originalStatus: invoiceStatus,
      },
    });

    // Create audit log for polling update
    await this.auditLogModel.create({
      subscription_id: String(subscription._id),
      vendor_id: subscription.vendor_id,
      action: AuditAction.SYSTEM_ACTION,
      description: `Payment status updated via polling: ${invoiceStatus}`,
      source: 'system',
      performed_by: await this.getSystemUserId(),
      success: true,
      metadata: {
        pollingMethod: 'myfatoorah_api',
        invoiceId: invoiceData.InvoiceId,
        paymentId: transaction?.PaymentId,
        originalStatus: invoiceStatus,
        updatedStatus: paymentStatus,
      },
    });
  }

  /**
   * Determine if subscription status should be updated based on payment status
   */
  private async shouldUpdateSubscriptionStatus(
    subscription: VendorSubscriptionDocument,
    currentPaymentStatus: string
  ): Promise<boolean> {
    // Always update if payment is completed (paid/failed/cancelled)
    if (['Paid', 'Failed', 'Canceled', 'Cancelled', 'Refunded'].includes(currentPaymentStatus)) {
      return true;
    }

    // Check if payment has been pending too long (more than 1 hour)
    if (subscription.pending_payment_created_at) {
      const pendingDuration = Date.now() - subscription.pending_payment_created_at.getTime();
      const oneHour = 60 * 60 * 1000;

      if (pendingDuration > oneHour && currentPaymentStatus === 'Pending') {
        // Still pending after 1 hour - might need attention
        return true;
      }
    }

    return false;
  }

  /**
   * Get subscriptions with pending payments that need status checking
   */
  private async getPendingPaymentSubscriptions(): Promise<VendorSubscriptionDocument[]> {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    return this.subscriptionModel
      .find({
        $or: [
          // Subscriptions with pending payment URLs
          {
            pending_payment_url: { $exists: true, $ne: null },
            pending_payment_invoice_id: { $exists: true, $ne: null },
          },
          // Past due subscriptions that might have payments in progress
          {
            status: SubscriptionStatus.PAST_DUE,
            last_payment_attempt: { $gte: oneHourAgo },
          },
          // Recently failed subscriptions that might have been retried
          {
            status: { $in: [SubscriptionStatus.PAST_DUE, SubscriptionStatus.EXPIRED] },
            failed_payment_count: { $gte: 1, $lt: 3 },
            last_payment_attempt: { $gte: oneHourAgo },
          },
        ],
      })
      .limit(100) // Limit to prevent overwhelming the API
      .exec();
  }

  /**
   * Manual trigger for payment status polling
   */
  async triggerManualPolling(): Promise<PaymentPollingResult> {
    this.logger.log('Manually triggering payment status polling');
    return this.pollPendingPayments();
  }

  /**
   * Check payment status for a specific subscription
   */
  async checkSpecificSubscriptionPaymentStatus(subscriptionId: string): Promise<{
    subscriptionId: string;
    statusChecked: boolean;
    statusUpdated: boolean;
    currentStatus?: string;
    paymentStatus?: string;
    error?: string;
  }> {
    try {
      const subscription = await this.subscriptionModel.findById(subscriptionId).exec();

      if (!subscription) {
        throw new Error(`Subscription ${subscriptionId} not found`);
      }

      if (!subscription.pending_payment_invoice_id) {
        return {
          subscriptionId,
          statusChecked: true,
          statusUpdated: false,
          currentStatus: subscription.status,
          error: 'No pending payment to check',
        };
      }

      const paymentStatus = await this.getPaymentStatus({
        invoiceId: subscription.pending_payment_invoice_id,
        customerReference: subscription.vendor_id,
      });

      if (!paymentStatus.IsSuccess) {
        throw new Error(`MyFatoorah API error: ${paymentStatus.Message}`);
      }

      const statusUpdated = await this.checkAndUpdateSubscriptionPaymentStatus(subscription);

      return {
        subscriptionId,
        statusChecked: true,
        statusUpdated,
        currentStatus: subscription.status,
        paymentStatus: paymentStatus.Data.InvoiceStatus,
      };
    } catch (error) {
      return {
        subscriptionId,
        statusChecked: false,
        statusUpdated: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Get polling statistics for monitoring
   */
  async getPollingStatistics(hoursBack: number = 24): Promise<{
    totalPollingRuns: number;
    totalSubscriptionsChecked: number;
    totalStatusUpdates: number;
    averagePollingDuration: number;
    errorRate: number;
    lastPollingRun?: Date;
    recentErrors: Array<{
      timestamp: Date;
      subscriptionId: string;
      error: string;
    }>;
  }> {
    const since = new Date(Date.now() - hoursBack * 60 * 60 * 1000);

    // Get recent polling audit logs
    const pollingLogs = await this.auditLogModel
      .find({
        action: AuditAction.SYSTEM_ACTION,
        createdAt: { $gte: since },
      })
      .sort({ createdAt: -1 })
      .exec();

    const errorLogs = pollingLogs.filter((log) => !log.success);
    const successLogs = pollingLogs.filter((log) => log.success);

    const totalPollingRuns = new Set(
      pollingLogs.map(
        (log) => log.createdAt?.toISOString().substring(0, 16) // Group by minute
      )
    ).size;

    const averagePollingDuration =
      successLogs.length > 0
        ? successLogs.reduce((sum, log) => sum + (log.duration_ms || 0), 0) / successLogs.length
        : 0;

    return {
      totalPollingRuns,
      totalSubscriptionsChecked: pollingLogs.length,
      totalStatusUpdates: successLogs.length,
      averagePollingDuration,
      errorRate: pollingLogs.length > 0 ? (errorLogs.length / pollingLogs.length) * 100 : 0,
      lastPollingRun: pollingLogs[0]?.createdAt,
      recentErrors: errorLogs.slice(0, 10).map((log) => ({
        timestamp: log.createdAt || new Date(),
        subscriptionId: log.subscription_id || 'unknown',
        error: log.error?.message || 'Unknown error',
      })),
    };
  }

  /**
   * Health check for payment polling service
   */
  async healthCheck(): Promise<{
    status: 'healthy' | 'degraded' | 'unhealthy';
    lastPollingRun?: Date;
    pendingSubscriptions: number;
    recentErrorRate: number;
    apiConnectivity: boolean;
  }> {
    try {
      // Check recent polling activity
      const stats = await this.getPollingStatistics(1); // Last hour

      // Test API connectivity
      let apiConnectivity = false;
      try {
        // Make a simple API call to test connectivity
        await this.api.get('/v2/GetPaymentMethods');
        apiConnectivity = true;
      } catch (error) {
        this.logger.warn('MyFatoorah API connectivity check failed:', error);
      }

      // Count pending subscriptions
      const pendingSubscriptions = await this.subscriptionModel.countDocuments({
        pending_payment_url: { $exists: true, $ne: null },
      });

      // Determine health status
      let status: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';

      if (!apiConnectivity) {
        status = 'unhealthy';
      } else if (stats.errorRate > 20 || pendingSubscriptions > 50) {
        status = 'degraded';
      }

      return {
        status,
        lastPollingRun: stats.lastPollingRun,
        pendingSubscriptions,
        recentErrorRate: stats.errorRate,
        apiConnectivity,
      };
    } catch (error) {
      this.logger.error('Health check failed:', error);
      return {
        status: 'unhealthy',
        pendingSubscriptions: 0,
        recentErrorRate: 100,
        apiConnectivity: false,
      };
    }
  }

  /**
   * Bulk check payment status for multiple subscriptions
   */
  async bulkCheckPaymentStatus(subscriptionIds: string[]): Promise<{
    totalChecked: number;
    statusUpdated: number;
    errors: Array<{
      subscriptionId: string;
      error: string;
    }>;
  }> {
    const result = {
      totalChecked: subscriptionIds.length,
      statusUpdated: 0,
      errors: [] as Array<{ subscriptionId: string; error: string }>,
    };

    for (const subscriptionId of subscriptionIds) {
      try {
        const checkResult = await this.checkSpecificSubscriptionPaymentStatus(subscriptionId);

        if (checkResult.statusUpdated) {
          result.statusUpdated++;
        }

        if (checkResult.error) {
          result.errors.push({
            subscriptionId,
            error: checkResult.error,
          });
        }
      } catch (error) {
        result.errors.push({
          subscriptionId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return result;
  }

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
      this.logger.warn('No admin user found for audit operations, using generated ObjectId');
      return new Types.ObjectId().toString();
    } catch (error) {
      this.logger.error('Failed to get system user:', error);
      // Last resort: create a new ObjectId (not ideal but prevents crashes)
      return new Types.ObjectId().toString();
    }
  }
}
