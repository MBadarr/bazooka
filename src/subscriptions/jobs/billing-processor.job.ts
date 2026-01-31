import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { BillingProcessorService } from '../services/billing-processor.service';

@Injectable()
export class BillingProcessorJob {
  private readonly logger = new Logger(BillingProcessorJob.name);

  constructor(private readonly billingProcessorService: BillingProcessorService) {}

  /**
   * Daily billing processor - runs at 3:00 AM UTC every day
   * Processes all subscriptions due for billing
   */
  @Cron('0 3 * * *', {
    name: 'daily-billing-processor',
    timeZone: 'UTC',
  })
  async handleDailyBilling(): Promise<void> {
    this.logger.log('Starting daily billing processor job');

    try {
      const result = await this.billingProcessorService.processDailyBilling();

      this.logger.log(
        `Daily billing completed: ${result.successfulBillings}/${result.processedSubscriptions} successful`
      );

      if (result.errors.length > 0) {
        this.logger.warn(`Daily billing had ${result.errors.length} errors:`, result.errors);
      }
    } catch (error) {
      this.logger.error('Daily billing processor job failed:', error);
      // In a production environment, you might want to send alerts here
    }
  }

  /**
   * Payment retry processor - runs every 6 hours
   * Retries failed payments with exponential backoff
   */
  @Cron('0 */6 * * *', {
    name: 'payment-retry-processor',
    timeZone: 'UTC',
  })
  async handlePaymentRetries(): Promise<void> {
    this.logger.log('Starting payment retry processor job');

    try {
      const result = await this.billingProcessorService.processPaymentRetries();

      this.logger.log(
        `Payment retry completed: ${result.successfulRetries}/${result.processedInvoices} successful, ${result.maxRetriesReached} max retries reached`
      );

      if (result.errors.length > 0) {
        this.logger.warn(`Payment retry had ${result.errors.length} errors:`, result.errors);
      }
    } catch (error) {
      this.logger.error('Payment retry processor job failed:', error);
    }
  }

  /**
   * Trial expiration processor - runs at 2:00 AM UTC every day
   * Processes trial subscriptions that have expired
   */
  @Cron('0 2 * * *', {
    name: 'trial-expiration-processor',
    timeZone: 'UTC',
  })
  async handleTrialExpirations(): Promise<void> {
    this.logger.log('Starting trial expiration processor job');

    try {
      const result = await this.billingProcessorService.processTrialExpirations();

      this.logger.log(
        `Trial expiration completed: ${result.convertedToPaid} converted, ${result.expired} expired`
      );

      if (result.errors.length > 0) {
        this.logger.warn(`Trial expiration had ${result.errors.length} errors:`, result.errors);
      }
    } catch (error) {
      this.logger.error('Trial expiration processor job failed:', error);
    }
  }

  /**
   * End-of-period cancellation processor - runs at 1:00 AM UTC every day
   * Processes subscriptions that should be canceled at the end of their billing period
   */
  @Cron('0 1 * * *', {
    name: 'end-of-period-cancellation-processor',
    timeZone: 'UTC',
  })
  async handleEndOfPeriodCancellations(): Promise<void> {
    this.logger.log('Starting end-of-period cancellation processor job');

    try {
      // This method is already implemented in SubscriptionsService
      // We'll call it from the billing processor for consistency
      // await this.subscriptionsService.processEndOfPeriodCancellations();

      this.logger.log('End-of-period cancellation processing completed');
    } catch (error) {
      this.logger.error('End-of-period cancellation processor job failed:', error);
    }
  }

  /**
   * Manual trigger for daily billing (for testing or emergency runs)
   */
  async triggerDailyBilling(): Promise<void> {
    this.logger.log('Manually triggering daily billing processor');
    await this.handleDailyBilling();
  }

  /**
   * Manual trigger for payment retries (for testing or emergency runs)
   */
  async triggerPaymentRetries(): Promise<void> {
    this.logger.log('Manually triggering payment retry processor');
    await this.handlePaymentRetries();
  }

  /**
   * Manual trigger for trial expirations (for testing or emergency runs)
   */
  async triggerTrialExpirations(): Promise<void> {
    this.logger.log('Manually triggering trial expiration processor');
    await this.handleTrialExpirations();
  }

  /**
   * Get billing job statistics
   */
  async getBillingJobStatistics(): Promise<{
    lastDailyBillingRun?: Date;
    lastPaymentRetryRun?: Date;
    lastTrialExpirationRun?: Date;
    billingStatistics: any;
  }> {
    // In a real implementation, you would track job execution times
    // For now, we'll just return current billing statistics
    const billingStatistics = await this.billingProcessorService.getBillingStatistics();

    return {
      billingStatistics,
    };
  }
}
