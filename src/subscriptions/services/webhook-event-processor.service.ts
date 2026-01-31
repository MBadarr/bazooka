import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as crypto from 'crypto';
import axios, { AxiosInstance } from 'axios';
import {
  VendorSubscription,
  VendorSubscriptionDocument,
  Invoice,
  InvoiceDocument,
  SubscriptionAuditLog,
  SubscriptionAuditLogDocument,
} from '../schemas';
import { SubscriptionStatus } from '../enums/subscription-status.enum';
import { InvoiceStatus } from '../enums/invoice-status.enum';
import { SubscriptionStatusManagerService } from './subscription-status-manager.service';
import { PaymentStatusPollingService } from './payment-status-polling.service';

export interface WebhookEventData {
  eventKey: string;
  providerEventId?: string;
  eventType: string;
  signature?: string;
  payload: Record<string, unknown>;
  headers: Record<string, unknown>;
  rawBody: Buffer;
}

export interface PaymentStatusResponse {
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
      TransactionValue: string;
      CustomerServiceCharge: number;
      DueValue: number;
      PaidCurrency: string;
      PaidCurrencyValue: number;
      IpAddress: string;
      Country: string;
      Currency: string;
      Error: string;
      CardNumber: string;
      ErrorCode: string;
    }>;
    Suppliers: unknown[];
  };
}

@Injectable()
export class WebhookEventProcessorService {
  private readonly logger = new Logger(WebhookEventProcessorService.name);
  private readonly api: AxiosInstance;
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>,
    @InjectModel(Invoice.name)
    private invoiceModel: Model<InvoiceDocument>,
    @InjectModel(SubscriptionAuditLog.name)
    private auditLogModel: Model<SubscriptionAuditLogDocument>,
    private readonly statusManagerService: SubscriptionStatusManagerService,
    private readonly pollingService: PaymentStatusPollingService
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
      timeout: 15000,
    });
  }

  /**
   * Verify webhook signature for security
   */
  verifyWebhookSignature(rawBody: Buffer, signature: string): boolean {
    const secret = process.env.MYFATOORAH_WEBHOOK_SECRET || '';
    if (!secret) {
      this.logger.warn('MyFatoorah webhook secret not configured');
      return false;
    }

    try {
      const expectedSignature = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

      // Support both hex and base64 signatures
      const isValidHex = signature === expectedSignature;
      const isValidBase64 = signature === Buffer.from(expectedSignature, 'hex').toString('base64');

      return isValidHex || isValidBase64;
    } catch (error) {
      this.logger.error('Error verifying webhook signature:', error);
      return false;
    }
  }

  /**
   * Get payment status from MyFatoorah Payment Status Check Endpoint
   */
  async getPaymentStatus(params: {
    invoiceId?: string;
    paymentId?: string;
  }): Promise<PaymentStatusResponse> {
    const { invoiceId, paymentId } = params;
    const KeyType = invoiceId ? 'InvoiceId' : 'PaymentId';
    const Key = invoiceId || paymentId;

    if (!Key) {
      throw new Error('Either invoiceId or paymentId is required');
    }

    try {
      const response = await this.api.post('/v2/GetPaymentStatus', {
        Key,
        KeyType,
      });

      this.logger.debug(`Payment status response for ${Key}:`, response.data);
      return response.data;
    } catch (error) {
      this.logger.error(`Failed to get payment status for ${Key}:`, error);
      throw error;
    }
  }

  /**
   * Process webhook event for subscription payments
   */
  async processWebhookEvent(eventData: WebhookEventData): Promise<void> {
    const startTime = Date.now();
    let auditLogId: string | undefined;

    try {
      // Extract invoice/payment information from webhook payload
      const payload = eventData.payload;
      const data = (payload?.Data as Record<string, unknown>) || payload;
      const invoiceId = (data?.InvoiceId as string) || (payload?.InvoiceId as string);
      const paymentId =
        (data?.PaymentId as string) ||
        ((data?.InvoiceTransactions as Array<Record<string, unknown>>)?.[0]?.PaymentId as string);

      if (!invoiceId && !paymentId) {
        this.logger.warn('Webhook event missing invoice ID and payment ID');
        return;
      }

      // Verify payment status using MyFatoorah Payment Status Check Endpoint
      const paymentStatusResponse = await this.getPaymentStatus({
        invoiceId,
        paymentId,
      });

      if (!paymentStatusResponse.IsSuccess) {
        throw new Error(`Payment status check failed: ${paymentStatusResponse.Message}`);
      }

      const paymentData = paymentStatusResponse.Data;
      const invoiceStatus = paymentData.InvoiceStatus;
      const customerReference = paymentData.CustomerReference;

      // Find related subscription or invoice
      const subscription = await this.findRelatedSubscription(invoiceId, customerReference);
      const invoice = await this.findRelatedInvoice(invoiceId);

      if (!subscription && !invoice) {
        this.logger.warn(`No related subscription or invoice found for invoice ID: ${invoiceId}`);
        return;
      }

      // Create audit log entry
      auditLogId = await this.createAuditLog({
        subscription_id: subscription?._id?.toString(),
        invoice_id: invoice?._id?.toString(),
        vendor_id: subscription?.vendor_id || invoice?.vendor_id,
        action: 'webhook_received',
        description: `Webhook received for invoice ${invoiceId} with status ${invoiceStatus}`,
        source: 'webhook',
        metadata: {
          eventKey: eventData.eventKey,
          providerEventId: eventData.providerEventId,
          eventType: eventData.eventType,
          invoiceId,
          paymentId,
          invoiceStatus,
          paymentStatusResponse: paymentData,
        },
        external_reference_id: invoiceId,
      });

      // Process payment events using status manager
      if (subscription) {
        let paymentStatus: 'success' | 'failed' | 'pending' | 'cancelled' | 'refunded';
        let failureReason: string | undefined;

        if (invoiceStatus === 'Paid') {
          paymentStatus = 'success';
        } else if (invoiceStatus === 'Failed') {
          paymentStatus = 'failed';
          failureReason = paymentData.Comments || 'Payment failed';
        } else if (invoiceStatus === 'Canceled') {
          paymentStatus = 'cancelled';
          failureReason = paymentData.Comments || 'Payment cancelled';
        } else if (invoiceStatus === 'Refunded' || invoiceStatus === 'PaidPartial') {
          paymentStatus = 'refunded';
        } else {
          paymentStatus = 'pending';
        }

        // Verify webhook data with API polling for critical payments
        if (['Paid', 'Failed', 'Canceled'].includes(invoiceStatus)) {
          try {
            const verificationResult = await this.pollingService.getPaymentStatus({
              invoiceId: paymentData.InvoiceId,
            });

            if (verificationResult.IsSuccess) {
              const apiStatus = verificationResult.Data.InvoiceStatus;

              if (apiStatus !== invoiceStatus) {
                this.logger.warn(
                  `Payment status mismatch detected! Webhook: ${invoiceStatus}, API: ${apiStatus} for invoice ${paymentData.InvoiceId}`
                );

                // Use API status as source of truth
                if (apiStatus === 'Paid') {
                  paymentStatus = 'success';
                } else if (apiStatus === 'Failed') {
                  paymentStatus = 'failed';
                } else if (apiStatus === 'Canceled') {
                  paymentStatus = 'cancelled';
                }

                // Log the discrepancy
                await this.auditLogModel.create({
                  subscription_id: (subscription._id as any).toString(),
                  vendor_id: subscription.vendor_id,
                  action: 'webhook_verification_mismatch',
                  description: `Webhook status (${invoiceStatus}) differs from API status (${apiStatus})`,
                  source: 'system',
                  performed_by: await this.getSystemUserId(),
                  success: true,
                  metadata: {
                    webhookStatus: invoiceStatus,
                    apiStatus: apiStatus,
                    invoiceId: paymentData.InvoiceId,
                    resolvedStatus: paymentStatus,
                  },
                });
              }
            }
          } catch (verificationError) {
            this.logger.warn(
              `Failed to verify webhook with API for invoice ${paymentData.InvoiceId}:`,
              verificationError
            );
            // Continue with webhook data if verification fails
          }
        }

        // Use status manager to handle payment status update
        await this.statusManagerService.handlePaymentStatusUpdate({
          subscriptionId: (subscription._id as any).toString(),
          invoiceId: invoice ? (invoice._id as any).toString() : undefined,
          paymentId: paymentData.InvoiceTransactions?.[0]?.PaymentId,
          paymentStatus,
          amount: paymentData.InvoiceValue,
          currency: 'KWD', // Default currency
          paymentMethod: paymentData.InvoiceTransactions?.[0]?.PaymentGateway || 'Unknown',
          transactionId: paymentData.InvoiceTransactions?.[0]?.TransactionId,
          failureReason,
          metadata: {
            webhookEventId: eventData.providerEventId,
            invoiceReference: paymentData.InvoiceReference,
            customerReference: paymentData.CustomerReference,
            processedAt: new Date(),
            verifiedWithAPI: true,
          },
        });
      }

      // Legacy processing for backward compatibility
      if (invoiceStatus === 'Paid') {
        await this.handlePaymentSuccess(subscription, invoice, paymentData);
      } else if (invoiceStatus === 'Failed' || invoiceStatus === 'Canceled') {
        await this.handlePaymentFailure(subscription, invoice, paymentData);
      } else if (invoiceStatus === 'Refunded' || invoiceStatus === 'PaidPartial') {
        await this.handleRefundEvent(subscription, invoice, paymentData);
      }
      // Process other statuses
      else {
        await this.handleOtherPaymentStatus(subscription, invoice, paymentData);
      }

      // Update audit log with success
      if (auditLogId) {
        await this.updateAuditLog(auditLogId, {
          success: true,
          duration_ms: Date.now() - startTime,
        });
      }

      this.logger.log(
        `Successfully processed webhook event ${eventData.eventKey} for invoice ${invoiceId}`
      );
    } catch (error) {
      this.logger.error('Error processing webhook event:', error);

      // Update audit log with error
      if (auditLogId) {
        await this.updateAuditLog(auditLogId, {
          success: false,
          duration_ms: Date.now() - startTime,
          error: {
            message: error instanceof Error ? error.message : 'Unknown error',
            stack: error instanceof Error ? error.stack : undefined,
            details: { eventData },
          },
        });
      }

      throw error;
    }
  }

  /**
   * Handle payment success events
   */
  private async handlePaymentSuccess(
    subscription: VendorSubscriptionDocument | null,
    invoice: InvoiceDocument | null,
    paymentData: PaymentStatusResponse['Data']
  ): Promise<void> {
    // Update invoice status if found
    if (invoice && invoice._id) {
      await this.invoiceModel.findByIdAndUpdate(invoice._id, {
        $set: {
          status: InvoiceStatus.PAID,
          paid_at: new Date(),
          amount_paid: paymentData.InvoiceValue,
          myfatoorah_payment_id: paymentData.InvoiceTransactions?.[0]?.PaymentId,
          metadata: {
            ...invoice.metadata,
            paymentStatusResponse: paymentData,
            webhookProcessedAt: new Date(),
          },
        },
      });

      await this.createAuditLog({
        subscription_id: subscription?._id?.toString(),
        invoice_id: invoice._id.toString(),
        vendor_id: invoice.vendor_id,
        action: 'invoice_paid',
        description: `Invoice ${invoice.invoice_number} marked as paid`,
        source: 'webhook',
        metadata: {
          invoiceId: paymentData.InvoiceId,
          paymentId: paymentData.InvoiceTransactions?.[0]?.PaymentId,
          amount: paymentData.InvoiceValue,
        },
        external_reference_id: paymentData.InvoiceId,
      });
    }

    // Update subscription status if found
    if (subscription && subscription._id) {
      const updateData: Record<string, unknown> = {};

      // If subscription is past_due, reactivate it
      if (subscription.status === SubscriptionStatus.PAST_DUE) {
        updateData.status = SubscriptionStatus.ACTIVE;
        updateData.failed_payment_count = 0;
        updateData.last_payment_attempt = new Date();

        // Clear pending payment fields on successful payment
        updateData.pending_payment_url = null;
        updateData.pending_payment_invoice_id = null;
        updateData.pending_payment_created_at = null;

        // Update billing period for successful payment
        const now = new Date();
        if (subscription.billing_cycle === 'monthly') {
          updateData.current_period_start = now;
          updateData.current_period_end = new Date(
            now.getFullYear(),
            now.getMonth() + 1,
            now.getDate()
          );
          updateData.next_billing_date = updateData.current_period_end;
        } else {
          updateData.current_period_start = now;
          updateData.current_period_end = new Date(
            now.getFullYear() + 1,
            now.getMonth(),
            now.getDate()
          );
          updateData.next_billing_date = updateData.current_period_end;
        }

        // Extend current period if this was a retry payment
        if (subscription.current_period_end < new Date()) {
          const billingCycle = subscription.billing_cycle;
          const nextPeriodEnd = new Date(subscription.current_period_end);

          if (billingCycle === 'monthly') {
            nextPeriodEnd.setMonth(nextPeriodEnd.getMonth() + 1);
          } else if (billingCycle === 'yearly') {
            nextPeriodEnd.setFullYear(nextPeriodEnd.getFullYear() + 1);
          }

          updateData.current_period_start = subscription.current_period_end;
          updateData.current_period_end = nextPeriodEnd;
          updateData.next_billing_date = nextPeriodEnd;
        }
      }

      if (Object.keys(updateData).length > 0) {
        await this.subscriptionModel.findByIdAndUpdate(subscription._id, { $set: updateData });

        await this.createAuditLog({
          subscription_id: subscription._id.toString(),
          invoice_id: invoice?._id?.toString(),
          vendor_id: subscription.vendor_id,
          action: 'payment_succeeded',
          description: `Payment succeeded for subscription, status updated to ${
            updateData.status || subscription.status
          }`,
          source: 'webhook',
          metadata: {
            invoiceId: paymentData.InvoiceId,
            paymentId: paymentData.InvoiceTransactions?.[0]?.PaymentId,
            amount: paymentData.InvoiceValue,
            previousStatus: subscription.status,
            newStatus: updateData.status || subscription.status,
          },
          external_reference_id: paymentData.InvoiceId,
        });
      }
    }
  }

  /**
   * Handle payment failure events
   */
  private async handlePaymentFailure(
    subscription: VendorSubscriptionDocument | null,
    invoice: InvoiceDocument | null,
    paymentData: PaymentStatusResponse['Data']
  ): Promise<void> {
    // Update invoice status if found
    if (invoice && invoice._id) {
      await this.invoiceModel.findByIdAndUpdate(invoice._id, {
        $set: {
          status: InvoiceStatus.VOID,
          metadata: {
            ...invoice.metadata,
            paymentStatusResponse: paymentData,
            webhookProcessedAt: new Date(),
            failureReason: paymentData.InvoiceTransactions?.[0]?.Error || 'Payment failed',
          },
        },
      });

      await this.createAuditLog({
        subscription_id: subscription?._id?.toString(),
        invoice_id: invoice._id.toString(),
        vendor_id: invoice.vendor_id,
        action: 'invoice_voided',
        description: `Invoice ${invoice.invoice_number} marked as voided due to payment failure`,
        source: 'webhook',
        metadata: {
          invoiceId: paymentData.InvoiceId,
          failureReason: paymentData.InvoiceTransactions?.[0]?.Error,
        },
        external_reference_id: paymentData.InvoiceId,
      });
    }

    // Update subscription status if found
    if (subscription && subscription._id) {
      const failedPaymentCount = (subscription.failed_payment_count || 0) + 1;
      const maxRetries = 3; // Configure as needed

      const updateData: Record<string, unknown> = {
        failed_payment_count: failedPaymentCount,
        last_payment_attempt: new Date(),
      };

      // If max retries exceeded, mark subscription as past_due
      if (failedPaymentCount >= maxRetries) {
        updateData.status = SubscriptionStatus.PAST_DUE;
      }

      await this.subscriptionModel.findByIdAndUpdate(subscription._id, { $set: updateData });

      await this.createAuditLog({
        subscription_id: subscription._id.toString(),
        invoice_id: invoice?._id?.toString(),
        vendor_id: subscription.vendor_id,
        action: 'payment_failed',
        description: `Payment failed for subscription (attempt ${failedPaymentCount}/${maxRetries})`,
        source: 'webhook',
        metadata: {
          invoiceId: paymentData.InvoiceId,
          failedPaymentCount,
          maxRetries,
          failureReason: paymentData.InvoiceTransactions?.[0]?.Error,
          newStatus: updateData.status || subscription.status,
        },
        external_reference_id: paymentData.InvoiceId,
      });
    }
  }

  /**
   * Handle refund events
   */
  private async handleRefundEvent(
    subscription: VendorSubscriptionDocument | null,
    invoice: InvoiceDocument | null,
    paymentData: PaymentStatusResponse['Data']
  ): Promise<void> {
    const isPartialRefund = paymentData.InvoiceStatus === 'PaidPartial';
    const refundStatus = isPartialRefund
      ? InvoiceStatus.PARTIALLY_REFUNDED
      : InvoiceStatus.REFUNDED;

    // Update invoice status if found
    if (invoice && invoice._id) {
      await this.invoiceModel.findByIdAndUpdate(invoice._id, {
        $set: {
          status: refundStatus,
          metadata: {
            ...invoice.metadata,
            paymentStatusResponse: paymentData,
            webhookProcessedAt: new Date(),
            refundProcessedAt: new Date(),
          },
        },
      });

      await this.createAuditLog({
        subscription_id: subscription?._id?.toString(),
        invoice_id: invoice._id.toString(),
        vendor_id: invoice.vendor_id,
        action: 'invoice_refunded',
        description: `Invoice ${invoice.invoice_number} ${
          isPartialRefund ? 'partially ' : ''
        }refunded`,
        source: 'webhook',
        metadata: {
          invoiceId: paymentData.InvoiceId,
          refundType: isPartialRefund ? 'partial' : 'full',
          amount: paymentData.InvoiceValue,
        },
        external_reference_id: paymentData.InvoiceId,
      });
    }

    // Log refund for subscription if found
    if (subscription && subscription._id) {
      await this.createAuditLog({
        subscription_id: subscription._id.toString(),
        invoice_id: invoice?._id?.toString(),
        vendor_id: subscription.vendor_id,
        action: 'payment_refunded',
        description: `Payment ${isPartialRefund ? 'partially ' : ''}refunded for subscription`,
        source: 'webhook',
        metadata: {
          invoiceId: paymentData.InvoiceId,
          refundType: isPartialRefund ? 'partial' : 'full',
          amount: paymentData.InvoiceValue,
        },
        external_reference_id: paymentData.InvoiceId,
      });
    }
  }

  /**
   * Handle other payment status events
   */
  private async handleOtherPaymentStatus(
    subscription: VendorSubscriptionDocument | null,
    invoice: InvoiceDocument | null,
    paymentData: PaymentStatusResponse['Data']
  ): Promise<void> {
    const invoiceStatus = paymentData.InvoiceStatus;

    this.logger.log(
      `Processing payment status: ${invoiceStatus} for invoice ${paymentData.InvoiceId}`
    );

    // Log the event for audit purposes
    if (subscription || invoice) {
      await this.createAuditLog({
        subscription_id: subscription?._id?.toString(),
        invoice_id: invoice?._id?.toString(),
        vendor_id: subscription?.vendor_id || invoice?.vendor_id,
        action: 'webhook_received',
        description: `Webhook received with status ${invoiceStatus}`,
        source: 'webhook',
        metadata: {
          invoiceId: paymentData.InvoiceId,
          invoiceStatus,
          paymentStatusResponse: paymentData,
        },
        external_reference_id: paymentData.InvoiceId,
      });
    }
  }

  /**
   * Find related subscription by invoice ID or customer reference
   */
  private async findRelatedSubscription(
    invoiceId: string,
    customerReference?: string
  ): Promise<VendorSubscriptionDocument | null> {
    // First try to find by MyFatoorah invoice ID in metadata
    let subscription = await this.subscriptionModel.findOne({
      'metadata.myfatoorah_invoice_id': invoiceId,
    });

    if (!subscription && customerReference) {
      // Try to find by vendor ID (customer reference should be vendor ID)
      if (Types.ObjectId.isValid(customerReference)) {
        subscription = await this.subscriptionModel.findOne({
          vendor_id: customerReference,
          status: { $in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE] },
        });
      }
    }

    return subscription;
  }

  /**
   * Find related invoice by MyFatoorah invoice ID
   */
  private async findRelatedInvoice(invoiceId: string): Promise<InvoiceDocument | null> {
    return this.invoiceModel.findOne({
      myfatoorah_invoice_id: invoiceId,
    });
  }

  /**
   * Create audit log entry
   */
  private async createAuditLog(logData: Partial<SubscriptionAuditLog>): Promise<string> {
    const auditLog = await this.auditLogModel.create({
      ...logData,
      createdAt: new Date(),
    });

    return auditLog._id?.toString() || '';
  }

  /**
   * Update existing audit log entry
   */
  private async updateAuditLog(
    auditLogId: string,
    updateData: Partial<SubscriptionAuditLog>
  ): Promise<void> {
    await this.auditLogModel.findByIdAndUpdate(auditLogId, {
      $set: updateData,
    });
  }

  /**
   * Generate event key for deduplication
   */
  generateEventKey(rawBody: Buffer, providerEventId?: string): string {
    if (providerEventId) {
      return `myfatoorah_${providerEventId}`;
    }

    // Generate hash from raw body for deduplication
    return `myfatoorah_${crypto.createHash('sha256').update(rawBody).digest('hex')}`;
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
      this.logger.warn('No admin user found for webhook operations, using generated ObjectId');
      return new Types.ObjectId().toString();
    } catch (error) {
      this.logger.error('Failed to get system user:', error);
      // Last resort: create a new ObjectId (not ideal but prevents crashes)
      return new Types.ObjectId().toString();
    }
  }
}
