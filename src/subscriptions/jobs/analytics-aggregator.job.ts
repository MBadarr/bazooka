import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SubscriptionAnalyticsService } from '../services/subscription-analytics.service';
import { RedisService } from '../../redis/redis.service';

import type {
  MRRCalculation,
  ChurnRateMetrics,
  SubscriptionMetrics,
  RevenueReport,
  AnalyticsDashboard,
} from '../services/subscription-analytics.service';

export interface AnalyticsAggregationResult {
  metricsUpdated: number;
  metrics: Record<string, unknown>;
  errors: Array<{ metric: string; error: string }>;
}

export interface AnalyticsJobStatistics {
  lastDailyAggregation?: Date;
  lastMRRCalculation?: Date;
  lastChurnCalculation?: Date;
  lastWeeklyReport?: Date;
  lastMonthlyReport?: Date;
  cacheStatistics: {
    totalCacheEntries: number;
    cacheHitRate: number;
    lastUpdated: Date;
  };
}

@Injectable()
export class AnalyticsAggregatorJob {
  private readonly logger = new Logger(AnalyticsAggregatorJob.name);
  private readonly CACHE_PREFIX = 'subscription:analytics';
  private readonly JOB_STATS_KEY = 'subscription:analytics:job_stats';

  constructor(
    private readonly subscriptionAnalyticsService: SubscriptionAnalyticsService,
    private readonly redisService: RedisService
  ) {}

  /**
   * Daily analytics aggregator - runs at 3:00 AM UTC every day
   * Aggregates subscription analytics data and updates cached metrics
   * Requirements: 6.5 - Update analytics daily at 03:00 UTC
   */
  @Cron('0 3 * * *', {
    name: 'daily-analytics-aggregator',
    timeZone: 'UTC',
  })
  async handleDailyAnalyticsAggregation(): Promise<void> {
    this.logger.log('Starting daily analytics aggregation job');

    try {
      const aggregationResult = await this.aggregateDailyAnalytics();

      this.logger.log(
        `Daily analytics aggregation completed: ${aggregationResult.metricsUpdated} metrics updated`
      );

      if (aggregationResult.errors.length > 0) {
        this.logger.warn(
          `Analytics aggregation had ${aggregationResult.errors.length} errors:`,
          aggregationResult.errors
        );
      }

      // Update performance cache
      await this.updateAnalyticsCache(aggregationResult.metrics);

      // Update job statistics
      await this.updateJobStatistics('lastDailyAggregation', new Date());
    } catch (error) {
      this.logger.error('Daily analytics aggregation job failed:', error);

      // Send critical alert for system failures
      await this.sendCriticalAlert('Daily analytics aggregation failed', error);
    }
  }

  /**
   * Hourly MRR calculation - runs at the top of every hour
   * Updates Monthly Recurring Revenue calculations
   */
  @Cron('0 * * * *', {
    name: 'hourly-mrr-calculation',
    timeZone: 'UTC',
  })
  async handleHourlyMRRCalculation(): Promise<void> {
    this.logger.log('Starting hourly MRR calculation');

    try {
      const mrrData = await this.subscriptionAnalyticsService.calculateMRR(false); // Force fresh calculation

      // Cache the MRR data for quick access
      await this.redisService.set(
        `${this.CACHE_PREFIX}:mrr:current`,
        JSON.stringify(mrrData),
        3600 // 1 hour TTL
      );

      this.logger.log(
        `MRR calculation completed: ${
          mrrData.current_mrr
        } KWD (Growth: ${mrrData.mrr_growth_percentage.toFixed(2)}%)`
      );

      // Update job statistics
      await this.updateJobStatistics('lastMRRCalculation', new Date());
    } catch (error) {
      this.logger.error('Hourly MRR calculation failed:', error);
    }
  }

  /**
   * Churn rate calculation - runs at 4:00 AM UTC every day
   * Calculates and updates churn rates for the previous month
   */
  @Cron('0 4 * * *', {
    name: 'daily-churn-calculation',
    timeZone: 'UTC',
  })
  async handleDailyChurnCalculation(): Promise<void> {
    this.logger.log('Starting daily churn rate calculation');

    try {
      const now = new Date();
      const startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const endDate = new Date(now.getFullYear(), now.getMonth(), 0);

      const churnData = await this.subscriptionAnalyticsService.calculateChurnRate(
        startDate,
        endDate,
        false
      );

      // Cache churn data
      await this.redisService.set(
        `${this.CACHE_PREFIX}:churn:current`,
        JSON.stringify(churnData),
        86400 // 24 hours TTL
      );

      this.logger.log(
        `Churn rate calculation completed: ${churnData.churn_rate.toFixed(2)}% churn rate`
      );

      // Alert if churn rate is above threshold
      if (churnData.churn_rate > 10) {
        // 10% threshold
        this.logger.warn(`High churn rate detected: ${churnData.churn_rate.toFixed(2)}%`);
        await this.sendChurnAlert(churnData);
      }

      // Update job statistics
      await this.updateJobStatistics('lastChurnCalculation', new Date());
    } catch (error) {
      this.logger.error('Daily churn calculation failed:', error);
    }
  }

  /**
   * Weekly analytics report - runs at 5:00 AM UTC every Monday
   * Generates comprehensive weekly analytics reports
   */
  @Cron('0 5 * * 1', {
    name: 'weekly-analytics-report',
    timeZone: 'UTC',
  })
  async handleWeeklyAnalyticsReport(): Promise<void> {
    this.logger.log('Generating weekly analytics report');

    try {
      const weeklyReport = await this.generateWeeklyReport();

      // Cache the weekly report
      await this.redisService.set(
        `${this.CACHE_PREFIX}:weekly:latest`,
        JSON.stringify(weeklyReport),
        604800 // 7 days TTL
      );

      this.logger.log('Weekly analytics report generated successfully');

      // Send report to stakeholders (in production)
      await this.sendWeeklyReport(weeklyReport);

      // Update job statistics
      await this.updateJobStatistics('lastWeeklyReport', new Date());
    } catch (error) {
      this.logger.error('Weekly analytics report generation failed:', error);
    }
  }

  /**
   * Monthly analytics report - runs at 6:00 AM UTC on the 1st of every month
   * Generates comprehensive monthly analytics reports
   */
  @Cron('0 6 1 * *', {
    name: 'monthly-analytics-report',
    timeZone: 'UTC',
  })
  async handleMonthlyAnalyticsReport(): Promise<void> {
    this.logger.log('Generating monthly analytics report');

    try {
      const monthlyReport = await this.generateMonthlyReport();

      // Cache the monthly report
      await this.redisService.set(
        `${this.CACHE_PREFIX}:monthly:latest`,
        JSON.stringify(monthlyReport),
        2592000 // 30 days TTL
      );

      this.logger.log('Monthly analytics report generated successfully');

      // Send report to stakeholders (in production)
      await this.sendMonthlyReport(monthlyReport);

      // Update job statistics
      await this.updateJobStatistics('lastMonthlyReport', new Date());
    } catch (error) {
      this.logger.error('Monthly analytics report generation failed:', error);
    }
  }

  /**
   * Real-time metrics updater - runs every 15 minutes
   * Updates real-time subscription metrics for dashboards
   */
  @Cron('*/15 * * * *', {
    name: 'realtime-metrics-updater',
    timeZone: 'UTC',
  })
  async handleRealtimeMetricsUpdate(): Promise<void> {
    try {
      const subscriptionMetrics = await this.subscriptionAnalyticsService.getSubscriptionMetrics(
        false
      );
      const statusDistribution =
        await this.subscriptionAnalyticsService.getSubscriptionStatusDistribution();

      const realtimeMetrics = {
        ...subscriptionMetrics,
        statusDistribution,
        lastUpdated: new Date(),
      };

      // Cache real-time metrics with short TTL
      await this.redisService.set(
        `${this.CACHE_PREFIX}:realtime`,
        JSON.stringify(realtimeMetrics),
        900 // 15 minutes TTL
      );

      // Update individual metric caches for quick access
      await Promise.all([
        this.redisService.set(
          'subscription:count:active',
          subscriptionMetrics.active_subscriptions.toString(),
          900
        ),
        this.redisService.set(
          'subscription:count:trial',
          subscriptionMetrics.trialing_subscriptions.toString(),
          900
        ),
        this.redisService.set(
          'subscription:count:pastdue',
          subscriptionMetrics.past_due_subscriptions.toString(),
          900
        ),
        this.redisService.set(
          'subscription:count:total',
          subscriptionMetrics.total_subscriptions.toString(),
          900
        ),
      ]);
    } catch (error) {
      this.logger.error('Real-time metrics update failed:', error);
    }
  }

  /**
   * Manual trigger for daily analytics aggregation
   */
  async triggerDailyAnalyticsAggregation(): Promise<AnalyticsAggregationResult> {
    this.logger.log('Manually triggering daily analytics aggregation');
    return await this.aggregateDailyAnalytics();
  }

  /**
   * Manual trigger for MRR calculation
   */
  async triggerMRRCalculation(): Promise<void> {
    this.logger.log('Manually triggering MRR calculation');
    await this.handleHourlyMRRCalculation();
  }

  /**
   * Manual trigger for churn calculation
   */
  async triggerChurnCalculation(): Promise<void> {
    this.logger.log('Manually triggering churn calculation');
    await this.handleDailyChurnCalculation();
  }

  /**
   * Clear all analytics cache
   */
  async clearAnalyticsCache(): Promise<void> {
    this.logger.log('Clearing analytics cache');
    await this.subscriptionAnalyticsService.clearAnalyticsCache();
  }

  /**
   * Get analytics job statistics
   */
  async getAnalyticsJobStatistics(): Promise<AnalyticsJobStatistics> {
    const jobStats = await this.redisService.get(this.JOB_STATS_KEY);
    const cacheStatistics = await this.getAnalyticsCacheStatistics();

    const stats = jobStats ? JSON.parse(jobStats) : {};

    return {
      lastDailyAggregation: stats.lastDailyAggregation
        ? new Date(stats.lastDailyAggregation)
        : undefined,
      lastMRRCalculation: stats.lastMRRCalculation ? new Date(stats.lastMRRCalculation) : undefined,
      lastChurnCalculation: stats.lastChurnCalculation
        ? new Date(stats.lastChurnCalculation)
        : undefined,
      lastWeeklyReport: stats.lastWeeklyReport ? new Date(stats.lastWeeklyReport) : undefined,
      lastMonthlyReport: stats.lastMonthlyReport ? new Date(stats.lastMonthlyReport) : undefined,
      cacheStatistics,
    };
  }

  /**
   * Aggregate daily analytics data
   */
  private async aggregateDailyAnalytics(): Promise<AnalyticsAggregationResult> {
    const result: AnalyticsAggregationResult = {
      metricsUpdated: 0,
      metrics: {},
      errors: [],
    };

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    const metricsToAggregate = [
      'mrr',
      'churnRate',
      'subscriptionMetrics',
      'revenueReport',
      'subscriptionCountByPlan',
      'subscriptionStatusDistribution',
    ];

    for (const metricType of metricsToAggregate) {
      try {
        let metricData;

        switch (metricType) {
          case 'mrr':
            metricData = await this.subscriptionAnalyticsService.calculateMRR(false);
            break;
          case 'churnRate':
            metricData = await this.subscriptionAnalyticsService.calculateChurnRate(
              startOfMonth,
              endOfMonth,
              false
            );
            break;
          case 'subscriptionMetrics':
            metricData = await this.subscriptionAnalyticsService.getSubscriptionMetrics(false);
            break;
          case 'revenueReport':
            metricData = await this.subscriptionAnalyticsService.generateRevenueReport(
              startOfMonth,
              endOfMonth,
              false
            );
            break;
          case 'subscriptionCountByPlan':
            metricData = await this.subscriptionAnalyticsService.getSubscriptionCountByPlan();
            break;
          case 'subscriptionStatusDistribution':
            metricData =
              await this.subscriptionAnalyticsService.getSubscriptionStatusDistribution();
            break;
          default:
            continue;
        }

        result.metrics[metricType] = metricData;
        result.metricsUpdated++;

        this.logger.debug(`Successfully aggregated ${metricType}`);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        result.errors.push({
          metric: metricType,
          error: errorMessage,
        });
        this.logger.error(`Failed to aggregate ${metricType}:`, error);
      }
    }

    return result;
  }

  /**
   * Update analytics cache with aggregated data
   */
  private async updateAnalyticsCache(metrics: Record<string, unknown>): Promise<void> {
    const cachePromises = [];
    const today = new Date().toISOString().slice(0, 10);

    for (const [metricType, data] of Object.entries(metrics)) {
      if (data) {
        const cacheKey = `${this.CACHE_PREFIX}:${metricType}:daily:${today}`;
        cachePromises.push(
          this.redisService.set(cacheKey, JSON.stringify(data), 86400) // 24 hours TTL
        );
      }
    }

    await Promise.all(cachePromises);
    this.logger.log(`Updated ${cachePromises.length} analytics cache entries`);
  }

  /**
   * Update job execution statistics
   */
  private async updateJobStatistics(
    jobType: keyof AnalyticsJobStatistics,
    timestamp: Date
  ): Promise<void> {
    try {
      const existingStats = await this.redisService.get(this.JOB_STATS_KEY);
      const stats = existingStats ? JSON.parse(existingStats) : {};

      stats[jobType] = timestamp.toISOString();

      await this.redisService.set(this.JOB_STATS_KEY, JSON.stringify(stats), 2592000); // 30 days TTL
    } catch (error) {
      this.logger.error('Failed to update job statistics:', error);
    }
  }

  /**
   * Generate weekly analytics report
   */
  private async generateWeeklyReport(): Promise<{
    reportType: string;
    period: { startDate: Date; endDate: Date };
    generatedAt: Date;
    subscriptionMetrics: SubscriptionMetrics;
    revenueReport: RevenueReport;
    churnMetrics: ChurnRateMetrics;
    mrrData: MRRCalculation;
    planDistribution: Array<{ plan_id: string; plan_name: string; count: number }>;
    summary: {
      totalRevenue: number;
      currentMRR: number;
      churnRate: number;
      totalSubscriptions: number;
      activeSubscriptions: number;
    };
  }> {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 7);

    const [subscriptionMetrics, revenueReport, churnMetrics, mrrData, planDistribution] =
      await Promise.all([
        this.subscriptionAnalyticsService.getSubscriptionMetrics(false),
        this.subscriptionAnalyticsService.generateRevenueReport(startDate, endDate, false),
        this.subscriptionAnalyticsService.calculateChurnRate(startDate, endDate, false),
        this.subscriptionAnalyticsService.calculateMRR(false),
        this.subscriptionAnalyticsService.getSubscriptionCountByPlan(),
      ]);

    return {
      reportType: 'weekly',
      period: { startDate, endDate },
      generatedAt: new Date(),
      subscriptionMetrics,
      revenueReport,
      churnMetrics,
      mrrData,
      planDistribution,
      summary: {
        totalRevenue: revenueReport.net_revenue,
        currentMRR: mrrData.current_mrr,
        churnRate: churnMetrics.churn_rate,
        totalSubscriptions: subscriptionMetrics.total_subscriptions,
        activeSubscriptions: subscriptionMetrics.active_subscriptions,
      },
    };
  }

  /**
   * Generate monthly analytics report
   */
  private async generateMonthlyReport(): Promise<{
    reportType: string;
    period: { startDate: Date; endDate: Date };
    generatedAt: Date;
    subscriptionMetrics: SubscriptionMetrics;
    revenueReport: RevenueReport;
    churnMetrics: ChurnRateMetrics;
    mrrData: MRRCalculation;
    planDistribution: Array<{ plan_id: string; plan_name: string; count: number }>;
    statusDistribution: Array<{ status: string; count: number; percentage: number }>;
    dashboardData: AnalyticsDashboard;
    summary: {
      totalRevenue: number;
      currentMRR: number;
      mrrGrowth: number;
      churnRate: number;
      totalSubscriptions: number;
      activeSubscriptions: number;
      topPerformingPlan: { plan_id: string; plan_name: string; count: number } | null;
    };
  }> {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - 1);

    const [
      subscriptionMetrics,
      revenueReport,
      churnMetrics,
      mrrData,
      planDistribution,
      statusDistribution,
      dashboardData,
    ] = await Promise.all([
      this.subscriptionAnalyticsService.getSubscriptionMetrics(false),
      this.subscriptionAnalyticsService.generateRevenueReport(startDate, endDate, false),
      this.subscriptionAnalyticsService.calculateChurnRate(startDate, endDate, false),
      this.subscriptionAnalyticsService.calculateMRR(false),
      this.subscriptionAnalyticsService.getSubscriptionCountByPlan(),
      this.subscriptionAnalyticsService.getSubscriptionStatusDistribution(),
      this.subscriptionAnalyticsService.getAnalyticsDashboard(startDate, endDate, false),
    ]);

    return {
      reportType: 'monthly',
      period: { startDate, endDate },
      generatedAt: new Date(),
      subscriptionMetrics,
      revenueReport,
      churnMetrics,
      mrrData,
      planDistribution,
      statusDistribution,
      dashboardData,
      summary: {
        totalRevenue: revenueReport.net_revenue,
        currentMRR: mrrData.current_mrr,
        mrrGrowth: mrrData.mrr_growth_percentage,
        churnRate: churnMetrics.churn_rate,
        totalSubscriptions: subscriptionMetrics.total_subscriptions,
        activeSubscriptions: subscriptionMetrics.active_subscriptions,
        topPerformingPlan: planDistribution.length > 0 ? planDistribution[0] : null,
      },
    };
  }

  /**
   * Get analytics cache statistics
   */
  private async getAnalyticsCacheStatistics(): Promise<{
    totalCacheEntries: number;
    cacheHitRate: number;
    lastUpdated: Date;
  }> {
    try {
      const client = this.redisService.getClientInstance();
      const cacheKeys = await client.keys(`${this.CACHE_PREFIX}:*`);

      // Get cache hit statistics (simplified implementation)
      const cacheStats = await this.redisService.get(`${this.CACHE_PREFIX}:cache_stats`);
      const stats = cacheStats ? JSON.parse(cacheStats) : { hits: 0, misses: 0 };

      const totalRequests = stats.hits + stats.misses;
      const cacheHitRate = totalRequests > 0 ? (stats.hits / totalRequests) * 100 : 0;

      return {
        totalCacheEntries: cacheKeys.length,
        cacheHitRate,
        lastUpdated: new Date(),
      };
    } catch (error) {
      this.logger.error('Failed to get cache statistics:', error);
      return {
        totalCacheEntries: 0,
        cacheHitRate: 0,
        lastUpdated: new Date(),
      };
    }
  }

  /**
   * Send churn alert when threshold is exceeded
   */
  private async sendChurnAlert(churnData: ChurnRateMetrics): Promise<void> {
    this.logger.warn('High churn rate alert would be sent:', {
      churnRate: churnData.churn_rate,
      churnedSubscriptions: churnData.churned_subscriptions,
      totalSubscriptions: churnData.total_subscriptions,
      period: `${churnData.period_start} to ${churnData.period_end}`,
      timestamp: new Date(),
    });

    // Store alert in cache for dashboard display
    const alertData = {
      type: 'high_churn_rate',
      severity: 'warning',
      churnRate: churnData.churn_rate,
      churnedCount: churnData.churned_subscriptions,
      totalSubscriptions: churnData.total_subscriptions,
      threshold: 10,
      period: {
        start: churnData.period_start,
        end: churnData.period_end,
      },
      timestamp: new Date(),
    };

    await this.redisService.set(
      `${this.CACHE_PREFIX}:alerts:churn:${Date.now()}`,
      JSON.stringify(alertData),
      86400 // 24 hours TTL
    );

    // In production, send alert to stakeholders
    // await this.notificationService.sendChurnAlert({
    //   churnRate: churnData.churn_rate,
    //   churnedCount: churnData.churned_subscriptions,
    //   threshold: 10,
    //   period: 'monthly',
    //   recipients: ['management@buzoku.com', 'analytics@buzoku.com'],
    // });
  }

  /**
   * Send weekly report to stakeholders
   */
  private async sendWeeklyReport(report: {
    period: { startDate: Date; endDate: Date };
    summary: {
      totalRevenue: number;
      currentMRR: number;
      activeSubscriptions: number;
    };
  }): Promise<void> {
    this.logger.log('Weekly analytics report generated:', {
      reportPeriod: report.period,
      totalRevenue: report.summary.totalRevenue,
      currentMRR: report.summary.currentMRR,
      activeSubscriptions: report.summary.activeSubscriptions,
    });

    // Store report summary for dashboard access
    await this.redisService.set(
      `${this.CACHE_PREFIX}:reports:weekly:summary`,
      JSON.stringify(report.summary),
      604800 // 7 days TTL
    );

    // In production, send report via email or dashboard notification
    // await this.notificationService.sendWeeklyAnalyticsReport({
    //   report,
    //   recipients: ['management@buzoku.com', 'analytics@buzoku.com'],
    // });
  }

  /**
   * Send monthly report to stakeholders
   */
  private async sendMonthlyReport(report: {
    period: { startDate: Date; endDate: Date };
    summary: {
      totalRevenue: number;
      currentMRR: number;
      mrrGrowth: number;
      churnRate: number;
    };
  }): Promise<void> {
    this.logger.log('Monthly analytics report generated:', {
      reportPeriod: report.period,
      totalRevenue: report.summary.totalRevenue,
      currentMRR: report.summary.currentMRR,
      mrrGrowth: report.summary.mrrGrowth,
      churnRate: report.summary.churnRate,
    });

    // Store report summary for dashboard access
    await this.redisService.set(
      `${this.CACHE_PREFIX}:reports:monthly:summary`,
      JSON.stringify(report.summary),
      2592000 // 30 days TTL
    );

    // In production, send comprehensive monthly report
    // await this.notificationService.sendMonthlyAnalyticsReport({
    //   report,
    //   recipients: ['management@buzoku.com', 'analytics@buzoku.com', 'board@buzoku.com'],
    // });
  }

  /**
   * Send critical alerts for system failures
   */
  private async sendCriticalAlert(title: string, error: unknown): Promise<void> {
    this.logger.error(`CRITICAL ALERT: ${title}`, error);

    // Store critical alert for immediate dashboard display
    const alertData = {
      type: 'system_failure',
      severity: 'critical',
      title,
      error: error instanceof Error ? error.message : JSON.stringify(error),
      service: 'subscription-analytics-aggregator',
      timestamp: new Date(),
    };

    await this.redisService.set(
      `${this.CACHE_PREFIX}:alerts:critical:${Date.now()}`,
      JSON.stringify(alertData),
      86400 // 24 hours TTL
    );

    // In production, send immediate alerts via multiple channels
    // await this.notificationService.sendCriticalAlert({
    //   title,
    //   error: error instanceof Error ? error.message : JSON.stringify(error),
    //   service: 'subscription-analytics-aggregator',
    //   severity: 'critical',
    //   timestamp: new Date(),
    // });
  }
}
