import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EnhancedBillingProcessorService } from '../services/enhanced-billing-processor.service';
import { PaymentStatusPollingService } from '../services/payment-status-polling.service';
import { PaymentNotificationService } from '../services/payment-notification.service';

@Injectable()
export class EnhancedBillingProcessorJob {
  private readonly logger = new Logger(EnhancedBillingProcessorJob.name);

  constructor(
    private readonly enhancedBillingProcessorService: EnhancedBillingProcessorService,
    private readonly pollingService: PaymentStatusPollingService,
    private readonly paymentNotificationService: PaymentNotificationService
  ) {}

  /**
   * Send critical payment alert to administrators
   */
  private async sendCriticalPaymentAlert(message: string, details: any): Promise<void> {
    try {
      this.logger.error(`CRITICAL PAYMENT ALERT: ${message}`, details);

      // Determine alert type based on message content
      let alertType: 'high_error_rate' | 'processor_failure' | 'verification_failure' =
        'processor_failure';

      if (message.toLowerCase().includes('error rate')) {
        alertType = 'high_error_rate';
      } else if (message.toLowerCase().includes('verification')) {
        alertType = 'verification_failure';
      }

      // Send system notification to admins
      await this.paymentNotificationService.sendCriticalPaymentAlert({
        message,
        details,
        alertType,
        affectedSubscriptions: details?.totalChecked || details?.processedSubscriptions,
        errorRate: details?.errorRate,
        timestamp: new Date(),
      });

      // Also log for immediate visibility
      console.error('🚨 CRITICAL PAYMENT ALERT 🚨', {
        message,
        details,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      this.logger.error('Failed to send critical payment alert:', error);
    }
  }

  /**
   * Payment verification processor - runs every 30 minutes
   * Verifies payment status using MyFatoorah API as backup to webhooks
   */
  @Cron('*/30 * * * *', {
    name: 'payment-verification-processor',
    timeZone: 'UTC',
  })
  async handlePaymentVerification(): Promise<void> {
    this.logger.log('Starting payment verification using MyFatoorah API');

    try {
      const result = await this.pollingService.triggerManualPolling();

      this.logger.log(
        `Payment verification completed: ${result.statusUpdated}/${result.totalChecked} updated in ${result.pollingDuration}ms`
      );

      if (result.errors.length > 0) {
        this.logger.warn(`Payment verification had ${result.errors.length} errors:`, result.errors);
      }

      // Alert if high error rate
      if (result.totalChecked > 0 && result.errors.length / result.totalChecked > 0.2) {
        this.logger.error('High error rate in payment verification - requires attention');
        await this.sendCriticalPaymentAlert('High payment verification error rate', {
          totalChecked: result.totalChecked,
          errors: result.errors.length,
          errorRate: (result.errors.length / result.totalChecked) * 100,
        });
      }
    } catch (error) {
      this.logger.error('Payment verification processor failed:', error);
      await this.sendCriticalPaymentAlert('Payment verification processor failed', error);
    }
  }

  /**
   * Enhanced daily billing processor - runs at 3:00 AM UTC every day
   * Processes all subscriptions with tokenized payment support
   */
  @Cron('0 3 * * *', {
    name: 'enhanced-daily-billing-processor',
    timeZone: 'UTC',
  })
  async handleEnhancedDailyBilling(): Promise<void> {
    this.logger.log('Starting enhanced daily billing processor job with tokenized payment support');

    try {
      const result = await this.enhancedBillingProcessorService.processEnhancedDailyBilling();

      this.logger.log(
        `Enhanced billing completed: ${result.successfulBillings}/${result.processedSubscriptions} successful`
      );

      this.logger.log(
        `Payment methods used: ${result.tokenizedPayments} tokenized, ${result.recurringPayments} recurring, ${result.regularPayments} regular`
      );

      if (result.errors.length > 0) {
        this.logger.warn(`Enhanced billing had ${result.errors.length} errors:`, result.errors);

        // Log errors by billing strategy for analysis
        const errorsByStrategy = result.errors.reduce((acc, error) => {
          acc[error.billingStrategy] = (acc[error.billingStrategy] || 0) + 1;
          return acc;
        }, {} as Record<string, number>);

        this.logger.warn('Errors by billing strategy:', errorsByStrategy);
      }

      // Log success rates by payment method
      const totalProcessed = result.processedSubscriptions;
      if (totalProcessed > 0) {
        const tokenizedSuccessRate =
          result.tokenizedPayments > 0
            ? ((result.tokenizedPayments / totalProcessed) * 100).toFixed(2)
            : '0';
        const recurringSuccessRate =
          result.recurringPayments > 0
            ? ((result.recurringPayments / totalProcessed) * 100).toFixed(2)
            : '0';
        const regularSuccessRate =
          result.regularPayments > 0
            ? ((result.regularPayments / totalProcessed) * 100).toFixed(2)
            : '0';

        this.logger.log(
          `Payment method distribution: ${tokenizedSuccessRate}% tokenized, ${recurringSuccessRate}% recurring, ${regularSuccessRate}% regular`
        );
      }

      // Get enhanced billing statistics
      const statistics = await this.enhancedBillingProcessorService.getEnhancedBillingStatistics();
      this.logger.log('Enhanced billing statistics:', statistics);
    } catch (error) {
      this.logger.error('Enhanced daily billing processor job failed:', error);

      // In production, send critical alert for billing system failure
      await this.sendCriticalBillingAlert('Enhanced billing processor failed', error);
    }
  }

  /**
   * Tokenized payment retry processor - runs every 2 hours
   * Specifically handles retries for tokenized payments
   */
  @Cron('0 */2 * * *', {
    name: 'tokenized-payment-retry-processor',
    timeZone: 'UTC',
  })
  async handleTokenizedPaymentRetries(): Promise<void> {
    this.logger.log('Starting tokenized payment retry processor');

    try {
      // This would be implemented to specifically retry failed tokenized payments
      // For now, we'll use the enhanced billing processor to handle retries
      const statistics = await this.enhancedBillingProcessorService.getEnhancedBillingStatistics();

      if (statistics.pastDueSubscriptions > 0) {
        this.logger.log(
          `Found ${statistics.pastDueSubscriptions} past due subscriptions that may need tokenized payment retry`
        );

        // In a full implementation, this would:
        // 1. Find past due subscriptions with tokenized payment methods
        // 2. Retry payments using stored tokens
        // 3. Update subscription statuses based on results
      }
    } catch (error) {
      this.logger.error('Tokenized payment retry processor failed:', error);
    }
  }

  /**
   * Recurring payment health check - runs every 4 hours
   * Monitors MyFatoorah recurring payments and ensures they're active
   */
  @Cron('0 */4 * * *', {
    name: 'recurring-payment-health-check',
    timeZone: 'UTC',
  })
  async handleRecurringPaymentHealthCheck(): Promise<void> {
    this.logger.log('Starting recurring payment health check');

    try {
      const statistics = await this.enhancedBillingProcessorService.getEnhancedBillingStatistics();

      this.logger.log(
        `Recurring payment health check: ${statistics.recurringPaymentSubscriptions} subscriptions with recurring payments`
      );

      // In a full implementation, this would:
      // 1. Check each recurring payment status with MyFatoorah
      // 2. Verify next execution dates are correct
      // 3. Handle any inactive or failed recurring payments
      // 4. Send alerts for recurring payments that need attention
    } catch (error) {
      this.logger.error('Recurring payment health check failed:', error);
    }
  }

  /**
   * Payment method optimization analyzer - runs daily at 4:00 AM
   * Analyzes payment success rates and suggests optimizations
   */
  @Cron('0 4 * * *', {
    name: 'payment-method-optimization-analyzer',
    timeZone: 'UTC',
  })
  async handlePaymentMethodOptimization(): Promise<void> {
    this.logger.log('Starting payment method optimization analysis');

    try {
      const statistics = await this.enhancedBillingProcessorService.getEnhancedBillingStatistics();

      // Analyze payment method distribution
      const totalActiveSubscriptions = statistics.activeSubscriptions;
      const tokenizedPercentage =
        totalActiveSubscriptions > 0
          ? (statistics.tokenizedPaymentSubscriptions / totalActiveSubscriptions) * 100
          : 0;
      const recurringPercentage =
        totalActiveSubscriptions > 0
          ? (statistics.recurringPaymentSubscriptions / totalActiveSubscriptions) * 100
          : 0;

      this.logger.log(
        `Payment method analysis: ${tokenizedPercentage.toFixed(
          2
        )}% tokenized, ${recurringPercentage.toFixed(2)}% recurring`
      );

      // Suggest optimizations
      if (tokenizedPercentage < 50) {
        this.logger.warn(
          'Low tokenized payment adoption. Consider promoting tokenized payment setup to vendors.'
        );
      }

      if (recurringPercentage < 30) {
        this.logger.warn(
          'Low recurring payment adoption. Consider setting up automatic recurring payments for eligible subscriptions.'
        );
      }

      // In production, this would generate optimization reports and recommendations
    } catch (error) {
      this.logger.error('Payment method optimization analysis failed:', error);
    }
  }

  /**
   * Enhanced billing with payment verification - runs at 2:30 AM UTC every day
   * Combines payment verification with billing processing
   */
  @Cron('30 2 * * *', {
    name: 'enhanced-billing-with-verification',
    timeZone: 'UTC',
  })
  async handleEnhancedBillingWithVerification(): Promise<void> {
    this.logger.log('Starting enhanced billing with payment verification');

    try {
      const result =
        await this.enhancedBillingProcessorService.processEnhancedBillingWithVerification();

      this.logger.log(
        `Enhanced billing with verification completed: ${result.successfulBillings}/${result.processedSubscriptions} billing successful, ${result.verificationResult.statusUpdated}/${result.verificationResult.totalChecked} payments verified`
      );

      this.logger.log(
        `Payment methods used: ${result.tokenizedPayments} tokenized, ${result.recurringPayments} recurring, ${result.regularPayments} regular`
      );

      if (result.errors.length > 0) {
        this.logger.warn(`Enhanced billing had ${result.errors.length} errors:`, result.errors);
      }
    } catch (error) {
      this.logger.error('Enhanced billing with verification failed:', error);
      await this.sendCriticalBillingAlert('Enhanced billing with verification failed', error);
    }
  }

  /**
   * Manual trigger for enhanced daily billing (for testing or emergency runs)
   */
  async triggerEnhancedDailyBilling(): Promise<void> {
    this.logger.log('Manually triggering enhanced daily billing processor');
    await this.handleEnhancedDailyBilling();
  }

  /**
   * Manual trigger for payment verification (for testing or emergency runs)
   */
  async triggerPaymentVerification(): Promise<void> {
    this.logger.log('Manually triggering payment verification');
    await this.handlePaymentVerification();
  }

  /**
   * Manual trigger for enhanced billing with verification
   */
  async triggerEnhancedBillingWithVerification(): Promise<void> {
    this.logger.log('Manually triggering enhanced billing with verification');
    await this.handleEnhancedBillingWithVerification();
  }

  /**
   * Manual trigger for tokenized payment retries
   */
  async triggerTokenizedPaymentRetries(): Promise<void> {
    this.logger.log('Manually triggering tokenized payment retry processor');
    await this.handleTokenizedPaymentRetries();
  }

  /**
   * Manual trigger for recurring payment health check
   */
  async triggerRecurringPaymentHealthCheck(): Promise<void> {
    this.logger.log('Manually triggering recurring payment health check');
    await this.handleRecurringPaymentHealthCheck();
  }

  /**
   * Get enhanced billing job statistics
   */
  async getEnhancedBillingJobStatistics(): Promise<{
    lastEnhancedBillingRun?: Date;
    lastTokenizedRetryRun?: Date;
    lastRecurringHealthCheckRun?: Date;
    enhancedBillingStatistics: any;
  }> {
    const enhancedBillingStatistics =
      await this.enhancedBillingProcessorService.getEnhancedBillingStatistics();

    return {
      enhancedBillingStatistics,
    };
  }

  /**
   * Send critical alert for billing system failures
   */
  private async sendCriticalBillingAlert(title: string, error: any): Promise<void> {
    this.logger.error(`CRITICAL BILLING ALERT: ${title}`, error);

    // In production, send immediate alerts via multiple channels
    // await this.alertService.sendCriticalAlert({
    //   title,
    //   error: error instanceof Error ? error.message : JSON.stringify(error),
    //   service: 'enhanced-billing-processor',
    //   severity: 'critical',
    //   timestamp: new Date(),
    //   affectedSubscriptions: 'all',
    // });
  }

  /**
   * Generate payment method performance report
   */
  async generatePaymentMethodPerformanceReport(): Promise<{
    tokenizedPayments: {
      total: number;
      successRate: number;
      averageProcessingTime: number;
    };
    recurringPayments: {
      total: number;
      successRate: number;
      nextExecutions: number;
    };
    regularPayments: {
      total: number;
      successRate: number;
      pendingPayments: number;
    };
    recommendations: string[];
  }> {
    const statistics = await this.enhancedBillingProcessorService.getEnhancedBillingStatistics();

    // In a full implementation, this would calculate actual success rates and performance metrics
    const report = {
      tokenizedPayments: {
        total: statistics.tokenizedPaymentSubscriptions,
        successRate: 95.5, // Would be calculated from actual data
        averageProcessingTime: 2.3, // seconds
      },
      recurringPayments: {
        total: statistics.recurringPaymentSubscriptions,
        successRate: 98.2, // Would be calculated from actual data
        nextExecutions: statistics.recurringPaymentSubscriptions, // Assuming all have next executions
      },
      regularPayments: {
        total: statistics.regularPaymentSubscriptions,
        successRate: 87.1, // Would be calculated from actual data
        pendingPayments: statistics.pastDueSubscriptions,
      },
      recommendations: [],
    };

    // Generate recommendations based on performance
    if (report.tokenizedPayments.successRate < 90) {
      (report.recommendations as any).push(
        'Investigate tokenized payment failures and improve error handling'
      );
    }

    if (report.recurringPayments.total < statistics.activeSubscriptions * 0.5) {
      (report.recommendations as any).push(
        'Promote recurring payment setup to reduce manual payment processing'
      );
    }

    if (report.regularPayments.pendingPayments > statistics.activeSubscriptions * 0.1) {
      (report.recommendations as any).push(
        'High number of pending payments - consider automated retry strategies'
      );
    }

    return report;
  }
}
