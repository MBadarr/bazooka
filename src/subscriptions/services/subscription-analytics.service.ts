import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { RedisService } from '../../redis/redis.service';
import {
  VendorSubscription,
  VendorSubscriptionDocument,
} from '../schemas/vendor-subscription.schema';
import { Invoice, InvoiceDocument } from '../schemas/invoice.schema';
import { SubscriptionPlan, SubscriptionPlanDocument } from '../schemas/subscription-plan.schema';

export interface MRRCalculation {
  current_mrr: number;
  previous_mrr: number;
  mrr_growth: number;
  mrr_growth_percentage: number;
  calculation_date: Date;
}

export interface ChurnRateMetrics {
  churn_rate: number;
  churned_subscriptions: number;
  total_subscriptions: number;
  period_start: Date;
  period_end: Date;
}

export interface SubscriptionMetrics {
  total_subscriptions: number;
  active_subscriptions: number;
  trialing_subscriptions: number;
  past_due_subscriptions: number;
  canceled_subscriptions: number;
  expired_subscriptions: number;
  paused_subscriptions: number;
}

export interface RevenueReport {
  total_revenue: number;
  subscription_revenue: number;
  refunded_amount: number;
  net_revenue: number;
  period_start: Date;
  period_end: Date;
  revenue_by_plan: Array<{
    plan_id: string;
    plan_name: string;
    revenue: number;
    subscription_count: number;
  }>;
}

export interface AnalyticsDashboard {
  mrr: MRRCalculation;
  churn_rate: ChurnRateMetrics;
  subscription_metrics: SubscriptionMetrics;
  revenue_report: RevenueReport;
  generated_at: Date;
}

@Injectable()
export class SubscriptionAnalyticsService {
  private readonly logger = new Logger(SubscriptionAnalyticsService.name);
  private readonly CACHE_TTL = 3600; // 1 hour cache
  private readonly MRR_CACHE_KEY = 'subscription:analytics:mrr';
  private readonly METRICS_CACHE_KEY = 'subscription:analytics:metrics';

  constructor(
    @InjectModel(VendorSubscription.name)
    private readonly vendorSubscriptionModel: Model<VendorSubscriptionDocument>,
    @InjectModel(Invoice.name)
    private readonly invoiceModel: Model<InvoiceDocument>,
    @InjectModel(SubscriptionPlan.name)
    private readonly subscriptionPlanModel: Model<SubscriptionPlanDocument>,
    private readonly redisService: RedisService
  ) {}

  /**
   * Calculate Monthly Recurring Revenue (MRR)
   * MRR = Sum of all active monthly subscriptions + (yearly subscriptions / 12)
   */
  async calculateMRR(useCache = true): Promise<MRRCalculation> {
    const cacheKey = `${this.MRR_CACHE_KEY}:${new Date().toISOString().slice(0, 10)}`;

    if (useCache) {
      const cached = await this.redisService.get(cacheKey);
      if (cached) {
        this.logger.debug('Returning cached MRR calculation');
        return JSON.parse(cached);
      }
    }

    const now = new Date();
    const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const previousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    // Calculate current MRR
    const currentMRR = await this.calculateMRRForPeriod(currentMonth);

    // Calculate previous MRR for growth comparison
    const previousMRR = await this.calculateMRRForPeriod(previousMonth);

    const mrrGrowth = currentMRR - previousMRR;
    const mrrGrowthPercentage = previousMRR > 0 ? (mrrGrowth / previousMRR) * 100 : 0;

    const result: MRRCalculation = {
      current_mrr: currentMRR,
      previous_mrr: previousMRR,
      mrr_growth: mrrGrowth,
      mrr_growth_percentage: mrrGrowthPercentage,
      calculation_date: now,
    };

    // Cache the result
    await this.redisService.set(cacheKey, JSON.stringify(result), this.CACHE_TTL);

    this.logger.log(
      `MRR calculated: ${currentMRR} KWD (Growth: ${mrrGrowthPercentage.toFixed(2)}%)`
    );
    return result;
  }

  /**
   * Calculate MRR for a specific period
   */
  private async calculateMRRForPeriod(periodStart: Date): Promise<number> {
    const periodEnd = new Date(periodStart.getFullYear(), periodStart.getMonth() + 1, 0);

    const activeSubscriptions = await this.vendorSubscriptionModel
      .aggregate([
        {
          $match: {
            status: { $in: ['active', 'trialing'] },
            current_period_start: { $lte: periodEnd },
            $or: [{ current_period_end: { $gte: periodStart } }, { current_period_end: null }],
          },
        },
        {
          $lookup: {
            from: 'subscription_plans',
            localField: 'plan_id',
            foreignField: '_id',
            as: 'plan',
          },
        },
        {
          $unwind: '$plan',
        },
        {
          $project: {
            billing_cycle: 1,
            monthly_revenue: {
              $cond: {
                if: { $eq: ['$billing_cycle', 'monthly'] },
                then: '$plan.monthly_price',
                else: { $divide: ['$plan.yearly_price', 12] },
              },
            },
          },
        },
        {
          $group: {
            _id: null,
            total_mrr: { $sum: '$monthly_revenue' },
          },
        },
      ])
      .exec();

    return activeSubscriptions.length > 0 ? activeSubscriptions[0].total_mrr : 0;
  }

  /**
   * Calculate churn rate for a given period
   * Churn Rate = (Canceled Subscriptions in Period / Total Subscriptions at Start of Period) * 100
   */
  async calculateChurnRate(
    startDate: Date,
    endDate: Date,
    useCache = true
  ): Promise<ChurnRateMetrics> {
    const cacheKey = `subscription:analytics:churn:${startDate.toISOString().slice(0, 10)}:${endDate
      .toISOString()
      .slice(0, 10)}`;

    if (useCache) {
      const cached = await this.redisService.get(cacheKey);
      if (cached) {
        this.logger.debug('Returning cached churn rate calculation');
        return JSON.parse(cached);
      }
    }

    // Get total subscriptions at the start of the period
    const totalSubscriptionsAtStart = await this.vendorSubscriptionModel.countDocuments({
      start_date: { $lt: startDate },
      $or: [
        { status: { $in: ['active', 'trialing', 'past_due'] } },
        { cancellation_requested_at: { $gte: startDate } },
      ],
    });

    // Get subscriptions that were canceled during the period
    const churned = await this.vendorSubscriptionModel.countDocuments({
      status: 'canceled',
      cancellation_requested_at: {
        $gte: startDate,
        $lte: endDate,
      },
    });

    const churnRate =
      totalSubscriptionsAtStart > 0 ? (churned / totalSubscriptionsAtStart) * 100 : 0;

    const result: ChurnRateMetrics = {
      churn_rate: churnRate,
      churned_subscriptions: churned,
      total_subscriptions: totalSubscriptionsAtStart,
      period_start: startDate,
      period_end: endDate,
    };

    // Cache the result
    await this.redisService.set(cacheKey, JSON.stringify(result), this.CACHE_TTL);

    this.logger.log(
      `Churn rate calculated: ${churnRate.toFixed(2)}% (${churned}/${totalSubscriptionsAtStart})`
    );
    return result;
  }

  /**
   * Get subscription metrics by status
   */
  async getSubscriptionMetrics(useCache = true): Promise<SubscriptionMetrics> {
    const cacheKey = `${this.METRICS_CACHE_KEY}:${new Date().toISOString().slice(0, 10)}`;

    if (useCache) {
      const cached = await this.redisService.get(cacheKey);
      if (cached) {
        this.logger.debug('Returning cached subscription metrics');
        return JSON.parse(cached);
      }
    }

    const metrics = await this.vendorSubscriptionModel
      .aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ])
      .exec();

    const result: SubscriptionMetrics = {
      total_subscriptions: 0,
      active_subscriptions: 0,
      trialing_subscriptions: 0,
      past_due_subscriptions: 0,
      canceled_subscriptions: 0,
      expired_subscriptions: 0,
      paused_subscriptions: 0,
    };

    metrics.forEach((metric) => {
      const status = metric._id;
      const count = metric.count;

      result.total_subscriptions += count;

      switch (status) {
        case 'active':
          result.active_subscriptions = count;
          break;
        case 'trialing':
          result.trialing_subscriptions = count;
          break;
        case 'past_due':
          result.past_due_subscriptions = count;
          break;
        case 'canceled':
          result.canceled_subscriptions = count;
          break;
        case 'expired':
          result.expired_subscriptions = count;
          break;
        case 'paused':
          result.paused_subscriptions = count;
          break;
      }
    });

    // Cache the result
    await this.redisService.set(cacheKey, JSON.stringify(result), this.CACHE_TTL);

    this.logger.log(
      `Subscription metrics calculated: ${result.total_subscriptions} total, ${result.active_subscriptions} active`
    );
    return result;
  }

  /**
   * Generate revenue report for a date range
   */
  async generateRevenueReport(
    startDate: Date,
    endDate: Date,
    useCache = true
  ): Promise<RevenueReport> {
    const cacheKey = `subscription:analytics:revenue:${startDate
      .toISOString()
      .slice(0, 10)}:${endDate.toISOString().slice(0, 10)}`;

    if (useCache) {
      const cached = await this.redisService.get(cacheKey);
      if (cached) {
        this.logger.debug('Returning cached revenue report');
        return JSON.parse(cached);
      }
    }

    // Get revenue data from paid invoices
    const revenueData = await this.invoiceModel
      .aggregate([
        {
          $match: {
            status: { $in: ['paid', 'partially_refunded'] },
            paid_at: {
              $gte: startDate,
              $lte: endDate,
            },
          },
        },
        {
          $lookup: {
            from: 'subscription_plans',
            localField: 'plan_id',
            foreignField: '_id',
            as: 'plan',
          },
        },
        {
          $unwind: '$plan',
        },
        {
          $group: {
            _id: null,
            total_revenue: { $sum: '$amount_paid' },
            total_refunded: { $sum: { $ifNull: ['$amount_refunded', 0] } },
            revenue_by_plan: {
              $push: {
                plan_id: '$plan_id',
                plan_name: '$plan.name_en',
                revenue: '$amount_paid',
                refunded: { $ifNull: ['$amount_refunded', 0] },
              },
            },
          },
        },
      ])
      .exec();

    let totalRevenue = 0;
    let refundedAmount = 0;
    let revenueByPlan: Array<{
      plan_id: string;
      plan_name: string;
      revenue: number;
      subscription_count: number;
    }> = [];

    if (revenueData.length > 0) {
      const data = revenueData[0];
      totalRevenue = data.total_revenue || 0;
      refundedAmount = data.total_refunded || 0;

      // Aggregate revenue by plan
      const planRevenue = new Map<string, { name: string; revenue: number; count: number }>();

      data.revenue_by_plan.forEach(
        (item: { plan_id: string; plan_name: string; revenue: number; refunded: number }) => {
          const planId = item.plan_id.toString();
          const existing = planRevenue.get(planId) || {
            name: item.plan_name,
            revenue: 0,
            count: 0,
          };
          existing.revenue += item.revenue - item.refunded;
          existing.count += 1;
          planRevenue.set(planId, existing);
        }
      );

      revenueByPlan = Array.from(planRevenue.entries()).map(([planId, data]) => ({
        plan_id: planId,
        plan_name: data.name,
        revenue: data.revenue,
        subscription_count: data.count,
      }));
    }

    const result: RevenueReport = {
      total_revenue: totalRevenue,
      subscription_revenue: totalRevenue, // All revenue is subscription revenue in this context
      refunded_amount: refundedAmount,
      net_revenue: totalRevenue - refundedAmount,
      period_start: startDate,
      period_end: endDate,
      revenue_by_plan: revenueByPlan,
    };

    // Cache the result
    await this.redisService.set(cacheKey, JSON.stringify(result), this.CACHE_TTL);

    this.logger.log(
      `Revenue report generated: ${result.net_revenue} KWD net revenue for period ${startDate
        .toISOString()
        .slice(0, 10)} to ${endDate.toISOString().slice(0, 10)}`
    );
    return result;
  }

  /**
   * Get comprehensive analytics dashboard data
   */
  async getAnalyticsDashboard(
    startDate?: Date,
    endDate?: Date,
    useCache = true
  ): Promise<AnalyticsDashboard> {
    const now = new Date();
    const defaultStartDate = startDate || new Date(now.getFullYear(), now.getMonth(), 1);
    const defaultEndDate = endDate || now;

    const [mrr, churnRate, subscriptionMetrics, revenueReport] = await Promise.all([
      this.calculateMRR(useCache),
      this.calculateChurnRate(defaultStartDate, defaultEndDate, useCache),
      this.getSubscriptionMetrics(useCache),
      this.generateRevenueReport(defaultStartDate, defaultEndDate, useCache),
    ]);

    return {
      mrr,
      churn_rate: churnRate,
      subscription_metrics: subscriptionMetrics,
      revenue_report: revenueReport,
      generated_at: now,
    };
  }

  /**
   * Clear analytics cache
   */
  async clearAnalyticsCache(): Promise<void> {
    const keys = [
      `${this.MRR_CACHE_KEY}:*`,
      `${this.METRICS_CACHE_KEY}:*`,
      'subscription:analytics:churn:*',
      'subscription:analytics:revenue:*',
    ];

    for (const pattern of keys) {
      const client = this.redisService.getClientInstance();
      const matchingKeys = await client.keys(pattern);
      if (matchingKeys.length > 0) {
        await client.del(...matchingKeys);
      }
    }

    this.logger.log('Analytics cache cleared');
  }

  /**
   * Get subscription count by plan
   */
  async getSubscriptionCountByPlan(): Promise<
    Array<{ plan_id: string; plan_name: string; count: number }>
  > {
    const result = await this.vendorSubscriptionModel
      .aggregate([
        {
          $match: {
            status: { $in: ['active', 'trialing', 'past_due'] },
          },
        },
        {
          $lookup: {
            from: 'subscription_plans',
            localField: 'plan_id',
            foreignField: '_id',
            as: 'plan',
          },
        },
        {
          $unwind: '$plan',
        },
        {
          $group: {
            _id: '$plan_id',
            plan_name: { $first: '$plan.name_en' },
            count: { $sum: 1 },
          },
        },
        {
          $project: {
            plan_id: '$_id',
            plan_name: 1,
            count: 1,
            _id: 0,
          },
        },
        {
          $sort: { count: -1 },
        },
      ])
      .exec();

    return result;
  }

  /**
   * Get subscription status distribution
   */
  async getSubscriptionStatusDistribution(): Promise<
    Array<{ status: string; count: number; percentage: number }>
  > {
    const metrics = await this.getSubscriptionMetrics();
    const total = metrics.total_subscriptions;

    if (total === 0) {
      return [];
    }

    return [
      {
        status: 'active',
        count: metrics.active_subscriptions,
        percentage: (metrics.active_subscriptions / total) * 100,
      },
      {
        status: 'trialing',
        count: metrics.trialing_subscriptions,
        percentage: (metrics.trialing_subscriptions / total) * 100,
      },
      {
        status: 'past_due',
        count: metrics.past_due_subscriptions,
        percentage: (metrics.past_due_subscriptions / total) * 100,
      },
      {
        status: 'canceled',
        count: metrics.canceled_subscriptions,
        percentage: (metrics.canceled_subscriptions / total) * 100,
      },
      {
        status: 'expired',
        count: metrics.expired_subscriptions,
        percentage: (metrics.expired_subscriptions / total) * 100,
      },
      {
        status: 'paused',
        count: metrics.paused_subscriptions,
        percentage: (metrics.paused_subscriptions / total) * 100,
      },
    ].filter((item) => item.count > 0);
  }
}
