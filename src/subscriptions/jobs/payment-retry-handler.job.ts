import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { BillingProcessorService } from '../services/billing-processor.service';

@Injectable()
export class PaymentRetryHandlerJob {
  private readonly logger = new Logger(PaymentRetryHandlerJob.name);

  constructor(private readonly billingProcessorService: BillingProcessorService) {}

  /**
   * Payment retry processor - runs every 6 hours
   * Retries failed payments with exponential backoff
   */
  @Cron('0 */6 * * *', {
    name: 'payment-retry-handler',
    timeZone: 'UTC',
  })
  async handlePaymentRetries(): Promise<void> {
    this.logger.log('Starting payment retry handler job');

    try {
      const result = await this.billingProcessorService.processPaymentRetries();

      this.logger.log(
        `Payment retry completed: ${result.successfulRetries}/${result.processedInvoices} successful, ${result.maxRetriesReached} max retries reached`
      );

      if (result.errors.length > 0) {
        this.logger.warn(`Payment retry had ${result.errors.length} errors:`, result.errors);

        // In production, you might want to send alerts for critical errors
        await this.handleCriticalErrors(result.errors);
      }

      // Log metrics for monitoring
      await this.logRetryMetrics(result);
    } catch (error) {
      this.logger.error('Payment retry handler job failed:', error);

      // In production, send critical alert
      await this.sendCriticalAlert('Payment retry handler failed', error);
    }
  }

  /**
   * Emergency payment retry - runs every hour during business hours
   * For high-priority payment failures that need immediate attention
   */
  @Cron('0 8-18 * * 1-5', {
    name: 'emergency-payment-retry',
    timeZone: 'UTC',
  })
  async handleEmergencyPaymentRetries(): Promise<void> {
    this.logger.log('Starting emergency payment retry handler');

    try {
      // Use more aggressive retry configuration for emergency retries
      const emergencyRetryConfig = {
        maxRetries: 5,
        retryDelays: [1, 3, 6, 12, 24], // More frequent retries in hours
        gracePeriodDays: 3, // Shorter grace period
      };

      const result = await this.billingProcessorService.processPaymentRetries(emergencyRetryConfig);

      if (result.processedInvoices > 0) {
        this.logger.log(
          `Emergency payment retry completed: ${result.successfulRetries}/${result.processedInvoices} successful`
        );
      }
    } catch (error) {
      this.logger.error('Emergency payment retry handler failed:', error);
    }
  }

  /**
   * Payment failure notification processor - runs every 2 hours
   * Sends notifications for payment failures and retry status
   */
  @Cron('0 */2 * * *', {
    name: 'payment-failure-notifications',
    timeZone: 'UTC',
  })
  async handlePaymentFailureNotifications(): Promise<void> {
    this.logger.log('Processing payment failure notifications');

    try {
      // This would integrate with the notification system
      // For now, we'll just log the notifications that would be sent
      const statistics = await this.billingProcessorService.getBillingStatistics();

      if (statistics.pastDueSubscriptions > 0) {
        this.logger.warn(
          `${statistics.pastDueSubscriptions} subscriptions are past due and may need attention`
        );

        // In production, send notifications to vendors and admins
        await this.sendPaymentFailureNotifications(statistics);
      }
    } catch (error) {
      this.logger.error('Payment failure notification processor failed:', error);
    }
  }

  /**
   * Manual trigger for payment retries (for testing or emergency runs)
   */
  async triggerPaymentRetries(): Promise<void> {
    this.logger.log('Manually triggering payment retry handler');
    await this.handlePaymentRetries();
  }

  /**
   * Manual trigger for emergency payment retries
   */
  async triggerEmergencyPaymentRetries(): Promise<void> {
    this.logger.log('Manually triggering emergency payment retry handler');
    await this.handleEmergencyPaymentRetries();
  }

  /**
   * Get payment retry statistics
   */
  async getPaymentRetryStatistics(): Promise<{
    lastRetryRun?: Date;
    lastEmergencyRetryRun?: Date;
    retryStatistics: any;
  }> {
    // In a real implementation, you would track job execution times
    const retryStatistics = await this.billingProcessorService.getBillingStatistics();

    return {
      retryStatistics,
    };
  }

  /**
   * Handle critical errors that require immediate attention
   */
  private async handleCriticalErrors(
    errors: Array<{ invoiceId: string; error: string }>
  ): Promise<void> {
    const criticalErrors = errors.filter(
      (error) =>
        error.error.includes('payment gateway') ||
        error.error.includes('network') ||
        error.error.includes('timeout')
    );

    if (criticalErrors.length > 0) {
      this.logger.error(
        `${criticalErrors.length} critical payment retry errors detected:`,
        criticalErrors
      );

      // In production, send immediate alerts to operations team
      await this.sendCriticalAlert('Critical payment retry errors', criticalErrors);
    }
  }

  /**
   * Log retry metrics for monitoring and analytics
   */
  private async logRetryMetrics(result: any): Promise<void> {
    const metrics = {
      timestamp: new Date(),
      processedInvoices: result.processedInvoices,
      successfulRetries: result.successfulRetries,
      failedRetries: result.failedRetries,
      maxRetriesReached: result.maxRetriesReached,
      successRate:
        result.processedInvoices > 0
          ? (result.successfulRetries / result.processedInvoices) * 100
          : 0,
    };

    this.logger.log('Payment retry metrics:', metrics);

    // In production, send metrics to monitoring system (e.g., CloudWatch, DataDog)
    // await this.metricsService.recordPaymentRetryMetrics(metrics);
  }

  /**
   * Send payment failure notifications to vendors and admins
   */
  private async sendPaymentFailureNotifications(statistics: any): Promise<void> {
    // In production, this would integrate with the notification service
    this.logger.log('Payment failure notifications would be sent:', {
      pastDueSubscriptions: statistics.pastDueSubscriptions,
      failedPayments: statistics.failedPayments,
      timestamp: new Date(),
    });

    // Example of what would be implemented:
    // await this.notificationService.sendPaymentFailureAlert({
    //   pastDueCount: statistics.pastDueSubscriptions,
    //   failedPaymentCount: statistics.failedPayments,
    //   recipients: ['admin@buzoku.com', 'billing@buzoku.com'],
    // });
  }

  /**
   * Send critical alerts for system failures
   */
  private async sendCriticalAlert(title: string, error: any): Promise<void> {
    this.logger.error(`CRITICAL ALERT: ${title}`, error);

    // In production, send immediate alerts via multiple channels
    // await this.alertService.sendCriticalAlert({
    //   title,
    //   error: error instanceof Error ? error.message : JSON.stringify(error),
    //   service: 'subscription-payment-retry',
    //   severity: 'critical',
    //   timestamp: new Date(),
    // });
  }
}
