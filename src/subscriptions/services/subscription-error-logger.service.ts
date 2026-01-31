import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  SubscriptionAuditLog,
  SubscriptionAuditLogDocument,
} from '../schemas/subscription-audit-log.schema';
import { AuditAction } from '../enums/audit-action.enum';

export interface ErrorContext {
  subscriptionId?: string;
  vendorId?: string;
  planId?: string;
  invoiceId?: string;
  paymentId?: string;
  userId?: string;
  action?: string;
  endpoint?: string;
  method?: string;
  userAgent?: string;
  ipAddress?: string;
  requestId?: string;
  sessionId?: string;
  [key: string]: any;
}

@Injectable()
export class SubscriptionErrorLoggerService {
  private readonly logger = new Logger(SubscriptionErrorLoggerService.name);

  constructor(
    @InjectModel(SubscriptionAuditLog.name)
    private auditLogModel: Model<SubscriptionAuditLogDocument>
  ) {}

  /**
   * Log subscription-related errors with context
   */
  async logError(
    error: Error,
    context: ErrorContext = {},
    severity: 'low' | 'medium' | 'high' | 'critical' = 'medium'
  ): Promise<void> {
    try {
      // Log to application logger
      this.logger.error(`Subscription Error [${severity.toUpperCase()}]: ${error.message}`, {
        error: error.stack,
        context,
      });

      // Create audit log entry for error tracking
      await this.auditLogModel.create({
        action: AuditAction.ERROR_OCCURRED,
        subscription_id: context.subscriptionId || null,
        vendor_id: context.vendorId || null,
        admin_user_id: context.userId || null,
        source: 'system_error',
        ip_address: context.ipAddress || null,
        user_agent: context.userAgent || null,
        request_method: context.method || null,
        request_url: context.endpoint || null,
        session_id:
          context.sessionId || `error_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
        request_id:
          context.requestId || `req_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
        success: false,
        error_message: error.message,
        error_stack: error.stack,
        metadata: {
          severity,
          errorType: error.constructor.name,
          ...context,
        },
      });
    } catch (auditError) {
      // If audit logging fails, at least log to application logger
      this.logger.error('Failed to create error audit log:', auditError);
    }
  }

  /**
   * Log payment-related errors
   */
  async logPaymentError(
    error: Error,
    paymentId?: string,
    invoiceId?: string,
    vendorId?: string,
    context: Partial<ErrorContext> = {}
  ): Promise<void> {
    await this.logError(
      error,
      {
        ...context,
        paymentId,
        invoiceId,
        vendorId,
        action: 'payment_processing',
      },
      'high'
    );
  }

  /**
   * Log subscription lifecycle errors
   */
  async logSubscriptionError(
    error: Error,
    subscriptionId?: string,
    vendorId?: string,
    action?: string,
    context: Partial<ErrorContext> = {}
  ): Promise<void> {
    await this.logError(
      error,
      {
        ...context,
        subscriptionId,
        vendorId,
        action,
      },
      'medium'
    );
  }

  /**
   * Log webhook processing errors
   */
  async logWebhookError(
    error: Error,
    webhookType?: string,
    externalId?: string,
    context: Partial<ErrorContext> = {}
  ): Promise<void> {
    await this.logError(
      error,
      {
        ...context,
        action: `webhook_${webhookType}`,
        paymentId: externalId,
      },
      'high'
    );
  }

  /**
   * Log billing and invoice errors
   */
  async logBillingError(
    error: Error,
    invoiceId?: string,
    subscriptionId?: string,
    vendorId?: string,
    context: Partial<ErrorContext> = {}
  ): Promise<void> {
    await this.logError(
      error,
      {
        ...context,
        invoiceId,
        subscriptionId,
        vendorId,
        action: 'billing_processing',
      },
      'high'
    );
  }

  /**
   * Log critical system errors that require immediate attention
   */
  async logCriticalError(error: Error, context: ErrorContext = {}): Promise<void> {
    await this.logError(error, context, 'critical');

    // For critical errors, also log to console for immediate visibility
    console.error('CRITICAL SUBSCRIPTION ERROR:', {
      message: error.message,
      stack: error.stack,
      context,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Get error statistics for monitoring
   */
  async getErrorStatistics(
    startDate: Date,
    endDate: Date
  ): Promise<{
    totalErrors: number;
    errorsBySeverity: Record<string, number>;
    errorsByType: Record<string, number>;
    errorsByAction: Record<string, number>;
  }> {
    try {
      const pipeline = [
        {
          $match: {
            success: false,
            createdAt: { $gte: startDate, $lte: endDate },
          },
        },
        {
          $group: {
            _id: null,
            totalErrors: { $sum: 1 },
            severityStats: {
              $push: '$metadata.severity',
            },
            typeStats: {
              $push: '$metadata.errorType',
            },
            actionStats: {
              $push: '$action',
            },
          },
        },
      ];

      const [result] = await this.auditLogModel.aggregate(pipeline);

      if (!result) {
        return {
          totalErrors: 0,
          errorsBySeverity: {},
          errorsByType: {},
          errorsByAction: {},
        };
      }

      const countOccurrences = (arr: string[]) => {
        return arr.reduce((acc, item) => {
          acc[item] = (acc[item] || 0) + 1;
          return acc;
        }, {} as Record<string, number>);
      };

      return {
        totalErrors: result.totalErrors,
        errorsBySeverity: countOccurrences(result.severityStats.filter(Boolean)),
        errorsByType: countOccurrences(result.typeStats.filter(Boolean)),
        errorsByAction: countOccurrences(result.actionStats.filter(Boolean)),
      };
    } catch (error) {
      this.logger.error('Failed to get error statistics:', error);
      return {
        totalErrors: 0,
        errorsBySeverity: {},
        errorsByType: {},
        errorsByAction: {},
      };
    }
  }
}
