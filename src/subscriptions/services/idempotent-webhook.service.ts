import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as crypto from 'crypto';
import {
  VendorSubscription,
  VendorSubscriptionDocument,
  SubscriptionAuditLog,
  SubscriptionAuditLogDocument,
} from '../schemas';
import { PaymentVerificationService } from './payment-verification.service';

export interface WebhookProcessingResult {
  eventKey: string;
  alreadyProcessed: boolean;
  success: boolean;
  subscriptionId?: string;
  previousStatus?: string;
  newStatus?: string;
  processingTimeMs: number;
  error?: string;
}

export interface WebhookEvent {
  eventKey: string;
  providerEventId?: string;
  eventType: string;
  signature: string;
  payload: Record<string, unknown>;
  headers: Record<string, string>;
  rawBody: Buffer;
  processedAt?: Date;
  processingResult?: WebhookProcessingResult;
}

@Injectable()
export class IdempotentWebhookService {
  private readonly logger = new Logger(IdempotentWebhookService.name);
  private readonly processedEvents = new Map<string, WebhookProcessingResult>();

  constructor(
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>,
    @InjectModel(SubscriptionAuditLog.name)
    private auditLogModel: Model<SubscriptionAuditLogDocument>,
    private readonly paymentVerificationService: PaymentVerificationService
  ) {}

  /**
   * Process webhook with idempotency guarantees
   */
  async processWebhookIdempotent(webhookEvent: WebhookEvent): Promise<WebhookProcessingResult> {
    const startTime = Date.now();
    const { eventKey } = webhookEvent;

    try {
      // Check if event was already processed (idempotency check)
      const existingResult = await this.checkIfEventProcessed(eventKey);
      if (existingResult) {
        this.logger.log(`Webhook event ${eventKey} already processed, returning cached result`);
        return existingResult;
      }

      // Verify webhook signature for security
      const isValidSignature = this.verifyWebhookSignature(
        webhookEvent.rawBody,
        webhookEvent.signature
      );

      if (!isValidSignature) {
        const result: WebhookProcessingResult = {
          eventKey,
          alreadyProcessed: false,
          success: false,
          processingTimeMs: Date.now() - startTime,
          error: 'Invalid webhook signature',
        };
        await this.recordWebhookProcessing(webhookEvent, result);
        return result;
      }

      // Extract payment information from webhook
      const paymentInfo = this.extractPaymentInfo(webhookEvent.payload);
      if (!paymentInfo.invoiceId) {
        const result: WebhookProcessingResult = {
          eventKey,
          alreadyProcessed: false,
          success: false,
          processingTimeMs: Date.now() - startTime,
          error: 'Missing invoice ID in webhook payload',
        };
        await this.recordWebhookProcessing(webhookEvent, result);
        return result;
      }

      // Find related subscription
      const subscription = await this.findRelatedSubscription(
        paymentInfo.invoiceId,
        paymentInfo.customerReference
      );

      if (!subscription) {
        const result: WebhookProcessingResult = {
          eventKey,
          alreadyProcessed: false,
          success: false,
          processingTimeMs: Date.now() - startTime,
          error: `No subscription found for invoice ${paymentInfo.invoiceId}`,
        };
        await this.recordWebhookProcessing(webhookEvent, result);
        return result;
      }

      const subscriptionId = (subscription._id as any).toString();
      const previousStatus = subscription.status;

      // Verify payment with MyFatoorah API (security measure)
      const verificationResult = await this.paymentVerificationService.verifyAndUpdatePayment(
        paymentInfo.invoiceId,
        paymentInfo.paymentId
      );

      // Check if webhook data matches API verification
      if (verificationResult.status !== paymentInfo.status) {
        this.logger.warn(
          `Webhook data mismatch for ${eventKey}: webhook=${paymentInfo.status}, api=${verificationResult.status}`
        );
        // Trust API response over webhook data
      }

      const result: WebhookProcessingResult = {
        eventKey,
        alreadyProcessed: false,
        success: verificationResult.isValid,
        subscriptionId,
        previousStatus,
        newStatus: verificationResult.status === 'Paid' ? 'active' : previousStatus,
        processingTimeMs: Date.now() - startTime,
        error: verificationResult.isValid ? undefined : 'Payment verification failed',
      };

      // Record webhook processing (for idempotency)
      await this.recordWebhookProcessing(webhookEvent, result);

      // Cache result in memory for quick lookup
      this.processedEvents.set(eventKey, result);

      this.logger.log(
        `Webhook ${eventKey} processed successfully: ${previousStatus} -> ${result.newStatus}`
      );

      return result;
    } catch (error) {
      const result: WebhookProcessingResult = {
        eventKey,
        alreadyProcessed: false,
        success: false,
        processingTimeMs: Date.now() - startTime,
        error: error instanceof Error ? error.message : 'Unknown error',
      };

      await this.recordWebhookProcessing(webhookEvent, result);
      this.logger.error(`Webhook processing failed for ${eventKey}:`, error);
      return result;
    }
  }

  /**
   * Check if webhook event was already processed
   */
  private async checkIfEventProcessed(eventKey: string): Promise<WebhookProcessingResult | null> {
    // Check memory cache first
    const cachedResult = this.processedEvents.get(eventKey);
    if (cachedResult) {
      return { ...cachedResult, alreadyProcessed: true };
    }

    // Check database for processed events
    const existingLog = await this.auditLogModel
      .findOne({
        'metadata.webhookEventKey': eventKey,
        action: 'webhook_processed',
      })
      .exec();

    if (existingLog) {
      const result: WebhookProcessingResult = {
        eventKey,
        alreadyProcessed: true,
        success: !existingLog.metadata?.success || false,
        subscriptionId: existingLog.subscription_id,
        previousStatus: existingLog.metadata?.previousStatus as any,
        newStatus: typeof existingLog.metadata?.newStatus as any,
        processingTimeMs: (existingLog.metadata?.processingTimeMs as any) || 0,
        error: existingLog.metadata?.error as any,
      };

      // Cache in memory for future requests
      this.processedEvents.set(eventKey, result);
      return result;
    }

    return null;
  }

  /**
   * Record webhook processing for idempotency
   */
  private async recordWebhookProcessing(
    webhookEvent: WebhookEvent,
    result: WebhookProcessingResult
  ): Promise<void> {
    try {
      await this.auditLogModel.create({
        subscription_id: result.subscriptionId,
        vendor_id: result.subscriptionId
          ? await this.getVendorIdFromSubscription(result.subscriptionId)
          : undefined,
        action: 'webhook_processed',
        description: `Webhook ${webhookEvent.eventKey} processed: ${
          result.success ? 'success' : 'failed'
        }`,
        source: 'webhook',
        metadata: {
          webhookEventKey: webhookEvent.eventKey,
          providerEventId: webhookEvent.providerEventId,
          eventType: webhookEvent.eventType,
          success: result.success,
          previousStatus: result.previousStatus,
          newStatus: result.newStatus,
          processingTimeMs: result.processingTimeMs,
          error: result.error,
          payload: webhookEvent.payload,
          headers: webhookEvent.headers,
        },
        external_reference_id: this.extractPaymentInfo(webhookEvent.payload).invoiceId,
      });
    } catch (error) {
      this.logger.error('Failed to record webhook processing:', error);
      // Don't throw error as this shouldn't block webhook processing
    }
  }

  /**
   * Verify webhook signature for security
   */
  private verifyWebhookSignature(rawBody: Buffer, signature: string): boolean {
    const secret = process.env.MYFATOORAH_WEBHOOK_SECRET;
    if (!secret) {
      this.logger.warn('MYFATOORAH_WEBHOOK_SECRET not configured, skipping signature verification');
      return true; // Allow in development, but log warning
    }

    try {
      const expectedSignature = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

      // Support multiple signature formats
      const isValid =
        signature === expectedSignature ||
        signature === `sha256=${expectedSignature}` ||
        signature === Buffer.from(expectedSignature, 'hex').toString('base64');

      if (!isValid) {
        this.logger.error('Webhook signature verification failed', {
          received: signature.substring(0, 10) + '...',
          expected: expectedSignature.substring(0, 10) + '...',
        });
      }

      return isValid;
    } catch (error) {
      this.logger.error('Webhook signature verification error:', error);
      return false;
    }
  }

  /**
   * Extract payment information from webhook payload
   */
  private extractPaymentInfo(payload: Record<string, unknown>): {
    invoiceId?: string;
    paymentId?: string;
    status: string;
    amount?: number;
    currency?: string;
    customerReference?: string;
  } {
    const data = (payload.Data as Record<string, unknown>) || payload;

    return {
      invoiceId: (data.InvoiceId as string) || (payload.InvoiceId as string),
      paymentId:
        (data.PaymentId as string) ||
        ((data.InvoiceTransactions as Array<Record<string, unknown>>)?.[0]?.PaymentId as string),
      status: (data.InvoiceStatus as string) || (payload.InvoiceStatus as string) || 'Unknown',
      amount: (data.InvoiceValue as number) || (payload.InvoiceValue as number),
      currency: (data.InvoiceDisplayValue as string)?.split(' ')[1] || 'KWD',
      customerReference:
        (data.CustomerReference as string) || (payload.CustomerReference as string),
    };
  }

  /**
   * Find subscription related to the webhook
   */
  private async findRelatedSubscription(
    invoiceId: string,
    customerReference?: string
  ): Promise<VendorSubscriptionDocument | null> {
    const query: Record<string, unknown> = {
      $or: [{ myfatoorah_subscription_id: invoiceId }, { pending_payment_invoice_id: invoiceId }],
    };

    if (customerReference) {
      (query as any).$or.push({ vendor_id: customerReference });
    }

    return this.subscriptionModel.findOne(query).populate('plan_id').exec();
  }

  /**
   * Get vendor ID from subscription ID
   */
  private async getVendorIdFromSubscription(subscriptionId: string): Promise<string | undefined> {
    try {
      const subscription = await this.subscriptionModel.findById(subscriptionId).exec();
      return subscription?.vendor_id;
    } catch (error) {
      this.logger.error('Failed to get vendor ID from subscription:', error);
      return undefined;
    }
  }

  /**
   * Generate event key for deduplication
   */
  generateEventKey(rawBody: Buffer, providerEventId?: string): string {
    if (providerEventId) {
      return `myfatoorah_${providerEventId}`;
    }

    // Generate hash from raw body if no provider event ID
    return `myfatoorah_${crypto.createHash('sha256').update(rawBody).digest('hex')}`;
  }

  /**
   * Clean up old processed events from memory cache
   */
  cleanupProcessedEventsCache(): void {
    // Keep only events from last 24 hours in memory
    const cutoffTime = Date.now() - 24 * 60 * 60 * 1000;

    for (const [eventKey, result] of this.processedEvents.entries()) {
      if (Date.now() - result.processingTimeMs > cutoffTime) {
        this.processedEvents.delete(eventKey);
      }
    }

    this.logger.log(
      `Cleaned up processed events cache, ${this.processedEvents.size} events remaining`
    );
  }

  /**
   * Get webhook processing statistics
   */
  async getWebhookStatistics(hours = 24): Promise<{
    totalWebhooks: number;
    successfulWebhooks: number;
    failedWebhooks: number;
    duplicateWebhooks: number;
    averageProcessingTime: number;
  }> {
    const cutoffTime = new Date(Date.now() - hours * 60 * 60 * 1000);

    const stats = await this.auditLogModel.aggregate([
      {
        $match: {
          action: 'webhook_processed',
          createdAt: { $gte: cutoffTime },
        },
      },
      {
        $group: {
          _id: null,
          totalWebhooks: { $sum: 1 },
          successfulWebhooks: {
            $sum: { $cond: [{ $eq: ['$metadata.success', true] }, 1, 0] },
          },
          failedWebhooks: {
            $sum: { $cond: [{ $eq: ['$metadata.success', false] }, 1, 0] },
          },
          averageProcessingTime: { $avg: '$metadata.processingTimeMs' },
        },
      },
    ]);

    const result = stats[0] || {
      totalWebhooks: 0,
      successfulWebhooks: 0,
      failedWebhooks: 0,
      averageProcessingTime: 0,
    };

    return {
      ...result,
      duplicateWebhooks: 0, // Would need to track duplicate event keys
    };
  }
}
