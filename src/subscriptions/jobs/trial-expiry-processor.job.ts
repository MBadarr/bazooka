import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { BillingProcessorService } from '../services/billing-processor.service';
import { SubscriptionsService } from '../services/subscriptions.service';

@Injectable()
export class TrialExpiryProcessorJob {
  private readonly logger = new Logger(TrialExpiryProcessorJob.name);

  constructor(
    private readonly billingProcessorService: BillingProcessorService,
    private readonly subscriptionsService: SubscriptionsService
  ) {}

  /**
   * Trial expiration processor - runs at 2:00 AM UTC every day
   * Processes trial subscriptions that have expired or are about to expire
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

      // Log metrics for monitoring
      await this.logTrialMetrics(result);
    } catch (error) {
      this.logger.error('Trial expiration processor job failed:', error);

      // Send critical alert for system failures
      await this.sendCriticalAlert('Trial expiration processor failed', error);
    }
  }

  /**
   * Trial reminder notifications - runs at 10:00 AM UTC every day
   * Sends reminder notifications for trials ending soon
   */
  @Cron('0 10 * * *', {
    name: 'trial-reminder-notifications',
    timeZone: 'UTC',
  })
  async handleTrialReminders(): Promise<void> {
    this.logger.log('Processing trial reminder notifications');

    try {
      // Send reminders for trials ending in 3 days
      const threeDayReminders = await this.sendTrialEndingReminders(3);

      // Send reminders for trials ending in 1 day
      const oneDayReminders = await this.sendTrialEndingReminders(1);

      // Send reminders for trials ending today
      const todayReminders = await this.sendTrialEndingReminders(0);

      this.logger.log(
        `Trial reminders sent: ${threeDayReminders} (3-day), ${oneDayReminders} (1-day), ${todayReminders} (today)`
      );
    } catch (error) {
      this.logger.error('Trial reminder notification processor failed:', error);
    }
  }

  /**
   * Trial conversion opportunity processor - runs at 6:00 PM UTC every day
   * Identifies and processes trial conversion opportunities
   */
  @Cron('0 18 * * *', {
    name: 'trial-conversion-opportunities',
    timeZone: 'UTC',
  })
  async handleTrialConversionOpportunities(): Promise<void> {
    this.logger.log('Processing trial conversion opportunities');

    try {
      const opportunities = await this.identifyConversionOpportunities();

      if (opportunities.length > 0) {
        this.logger.log(`Found ${opportunities.length} trial conversion opportunities`);

        // Send targeted conversion notifications
        await this.sendConversionOpportunityNotifications(opportunities);
      }
    } catch (error) {
      this.logger.error('Trial conversion opportunity processor failed:', error);
    }
  }

  /**
   * Expired trial cleanup - runs at 4:00 AM UTC every day
   * Cleans up expired trials and handles post-expiry actions
   */
  @Cron('0 4 * * *', {
    name: 'expired-trial-cleanup',
    timeZone: 'UTC',
  })
  async handleExpiredTrialCleanup(): Promise<void> {
    this.logger.log('Starting expired trial cleanup');

    try {
      const cleanupResult = await this.cleanupExpiredTrials();

      this.logger.log(
        `Expired trial cleanup completed: ${cleanupResult.cleanedUp} trials processed`
      );

      if (cleanupResult.errors.length > 0) {
        this.logger.warn(
          `Trial cleanup had ${cleanupResult.errors.length} errors:`,
          cleanupResult.errors
        );
      }
    } catch (error) {
      this.logger.error('Expired trial cleanup job failed:', error);
    }
  }

  /**
   * Manual trigger for trial expiration processing
   */
  async triggerTrialExpirations(): Promise<void> {
    this.logger.log('Manually triggering trial expiration processor');
    await this.handleTrialExpirations();
  }

  /**
   * Manual trigger for trial reminder notifications
   */
  async triggerTrialReminders(): Promise<void> {
    this.logger.log('Manually triggering trial reminder notifications');
    await this.handleTrialReminders();
  }

  /**
   * Get trial processing statistics
   */
  async getTrialProcessingStatistics(): Promise<{
    lastExpirationRun?: Date;
    lastReminderRun?: Date;
    lastCleanupRun?: Date;
    trialStatistics: any;
  }> {
    // In a real implementation, you would track job execution times
    const trialStatistics = await this.getTrialStatistics();

    return {
      trialStatistics,
    };
  }

  /**
   * Send trial ending reminder notifications
   */
  private async sendTrialEndingReminders(daysUntilExpiry: number): Promise<number> {
    try {
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + daysUntilExpiry);

      // Find trials ending on the target date
      const trialsEndingSoon = await this.subscriptionsService.getTrialsEndingOn(targetDate);

      let remindersSent = 0;

      for (const subscription of trialsEndingSoon) {
        try {
          await this.sendTrialReminderNotification(subscription, daysUntilExpiry);
          remindersSent++;
        } catch (error) {
          this.logger.error(
            `Failed to send trial reminder for subscription ${subscription._id as any}:`,
            error
          );
        }
      }

      return remindersSent;
    } catch (error) {
      this.logger.error(`Failed to send ${daysUntilExpiry}-day trial reminders:`, error);
      return 0;
    }
  }

  /**
   * Send individual trial reminder notification
   */
  private async sendTrialReminderNotification(
    subscription: any,
    daysUntilExpiry: number
  ): Promise<void> {
    const reminderType =
      daysUntilExpiry === 0
        ? 'ending_today'
        : daysUntilExpiry === 1
        ? 'ending_tomorrow'
        : 'ending_soon';

    // In production, this would integrate with the notification service
    this.logger.log(`Trial reminder notification would be sent:`, {
      subscriptionId: subscription._id as any,
      vendorId: subscription.vendor_id,
      reminderType,
      daysUntilExpiry,
      trialEndsAt: subscription.trial_ends_at,
    });

    // Example of what would be implemented:
    // await this.notificationService.sendTrialReminderNotification({
    //   vendorId: subscription.vendor_id,
    //   subscriptionId: subscription._id as any,
    //   planName: subscription.plan_id.name_en,
    //   daysUntilExpiry,
    //   trialEndsAt: subscription.trial_ends_at,
    //   upgradeUrl: `${process.env.FRONTEND_URL}/subscription/upgrade`,
    //   reminderType,
    // });
  }

  /**
   * Identify trial conversion opportunities
   */
  private async identifyConversionOpportunities(): Promise<any[]> {
    try {
      // Find active trials that are good conversion candidates
      const conversionCandidates = await this.subscriptionsService.getTrialConversionCandidates({
        minDaysActive: 7, // At least 7 days into trial
        maxDaysRemaining: 7, // Less than 7 days remaining
        hasPaymentMethod: false, // No payment method added yet
        hasActivity: true, // Some platform activity
      });

      return conversionCandidates;
    } catch (error) {
      this.logger.error('Failed to identify trial conversion opportunities:', error);
      return [];
    }
  }

  /**
   * Send conversion opportunity notifications
   */
  private async sendConversionOpportunityNotifications(opportunities: any[]): Promise<void> {
    for (const opportunity of opportunities) {
      try {
        // In production, send targeted conversion notifications
        this.logger.log('Conversion opportunity notification would be sent:', {
          subscriptionId: opportunity._id as any,
          vendorId: opportunity.vendor_id,
          planName: opportunity.plan_id?.name_en,
          daysRemaining: Math.ceil(
            (opportunity.trial_ends_at.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)
          ),
        });

        // Example implementation:
        // await this.notificationService.sendTrialConversionNotification({
        //   vendorId: opportunity.vendor_id,
        //   subscriptionId: opportunity._id as any,
        //   planName: opportunity.plan_id.name_en,
        //   trialEndsAt: opportunity.trial_ends_at,
        //   specialOffer: this.generateSpecialOffer(opportunity),
        //   upgradeUrl: `${process.env.FRONTEND_URL}/subscription/upgrade?promo=trial_convert`,
        // });
      } catch (error) {
        this.logger.error(
          `Failed to send conversion opportunity notification for ${opportunity._id as any}:`,
          error
        );
      }
    }
  }

  /**
   * Clean up expired trials
   */
  private async cleanupExpiredTrials(): Promise<{
    cleanedUp: number;
    errors: Array<{ subscriptionId: string; error: string }>;
  }> {
    const result = {
      cleanedUp: 0,
      errors: [] as Array<{ subscriptionId: string; error: string }>,
    };

    try {
      // Find trials that expired more than 30 days ago
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - 30);

      const expiredTrials = await this.subscriptionsService.getExpiredTrialsOlderThan(cutoffDate);

      for (const subscription of expiredTrials) {
        try {
          // Perform cleanup actions
          await this.performTrialCleanup(subscription);
          result.cleanedUp++;
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          result.errors.push({
            subscriptionId: (subscription._id as any).toString(),
            error: errorMessage,
          });
        }
      }

      return result;
    } catch (error) {
      this.logger.error('Failed to cleanup expired trials:', error);
      throw error;
    }
  }

  /**
   * Perform cleanup for a specific expired trial
   */
  private async performTrialCleanup(subscription: any): Promise<void> {
    // Archive subscription data
    await this.subscriptionsService.archiveExpiredSubscription(
      (subscription._id as any).toString()
    );

    // Clean up related data (if needed)
    // await this.cleanupSubscriptionRelatedData(subscription);

    this.logger.log(`Cleaned up expired trial subscription ${subscription._id as any}`);
  }

  /**
   * Get trial statistics for monitoring
   */
  private async getTrialStatistics(): Promise<{
    activeTrials: number;
    trialsEndingToday: number;
    trialsEndingThisWeek: number;
    averageTrialDuration: number;
    conversionRate: number;
  }> {
    try {
      const statistics = await this.subscriptionsService.getTrialStatistics();
      return statistics;
    } catch (error) {
      this.logger.error('Failed to get trial statistics:', error);
      return {
        activeTrials: 0,
        trialsEndingToday: 0,
        trialsEndingThisWeek: 0,
        averageTrialDuration: 0,
        conversionRate: 0,
      };
    }
  }

  /**
   * Log trial metrics for monitoring and analytics
   */
  private async logTrialMetrics(result: any): Promise<void> {
    const metrics = {
      timestamp: new Date(),
      processedTrials: result.processedTrials,
      convertedToPaid: result.convertedToPaid,
      expired: result.expired,
      conversionRate:
        result.processedTrials > 0 ? (result.convertedToPaid / result.processedTrials) * 100 : 0,
    };

    this.logger.log('Trial processing metrics:', metrics);

    // In production, send metrics to monitoring system
    // await this.metricsService.recordTrialProcessingMetrics(metrics);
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
    //   service: 'subscription-trial-expiry',
    //   severity: 'critical',
    //   timestamp: new Date(),
    // });
  }
}
