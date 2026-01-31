/* eslint-disable @typescript-eslint/no-explicit-any */
import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../users/schemas/user.schema';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import { Vendor, VendorDocument } from '../vendors/schemas/vendor.schema';
import { Kyc, KycDocument } from '../kyc/schemas/kyc.schema';
import { Review, ReviewDocument } from '../reviews/schemas/review.schema';
import { Category } from '../categories/schemas/category.schema';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import { UserPoints, UserPointsSchema } from '../loyalty/schema/user-points.schema';
import { Document } from 'mongoose';
import { UserRole, UserStatus } from '../users/schemas/user.enums';
import { OrderStatus } from '../orders/schemas/order.schema';
import { VendorStatus } from '../vendors/schemas/vendor.schema';
import { Invoice, InvoiceDocument } from '../subscriptions/schemas/invoice.schema';
import {
  SubscriptionPlan,
  SubscriptionPlanDocument,
} from '../subscriptions/schemas/subscription-plan.schema';

import {
  DashboardAnalyticsResponseDto,
  PlatformKpiResponseDto,
  MetricDto,
  RecentActivityDto,
  CombinedAnalyticsResponseDto,
  SalesTrendPointDto,
  TopCategoryDto,
  PeakHourDto,
  CustomerSatisfactionDto,
  VendorAnalyticsResponseDto,
  VendorRevenueDto,
  TopPerformingVendorDto,
  ProductAnalyticsResponseDto,
  CategoryDistributionDto,
  CategoryPerformanceDto,
  TopProductDto,
  CustomerEngagementResponseDto,
  VendorDashboardResponseDto,
} from './dto/dashboard-analytics-response.dto';
import {
  VendorSalesAnalyticsResponseDto,
  PerformanceTrendPointDto,
  RealTimeSalesPointDto,
  TopProductDto as VendorTopProductDto,
  PeakHourPointDto,
  VendorProductSalesResponseDto,
  ProductSalesItemDto,
  VendorCustomerDemandResponseDto,
  CustomerRetentionPointDto,
  CustomerInsightsDto,
  CustomerOrderingPatternsDto,
  VendorSalesBreakdownResponseDto,
  CategoryRevenueDto,
  VendorPerformanceResponseDto,
} from './dto/vendor-sales-analytics-response.dto';
import {
  VendorFinancialStatsResponseDto,
  VendorFinancialStatsDto,
  FinancialMetricDto,
  RevenueVsFeesPointDto,
  DailyPerformancePointDto,
} from './dto/vendor-financial-stats-response.dto';
import {
  AdminFinancialDashboardResponseDto,
  RevenueByVendorDto,
  RevenueBySubscriptionPlanDto,
  MonthlyTransactionPointDto,
  PayoutStatusSummaryDto,
  CommissionBreakdownDto,
} from './dto/admin-financial-dashboard-response.dto';

@Injectable()
export class DashboardAnalyticsService {
  private readonly logger = new Logger(DashboardAnalyticsService.name);

  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    @InjectModel(Order.name) private orderModel: Model<OrderDocument>,
    @InjectModel(Vendor.name) private vendorModel: Model<VendorDocument>,
    @InjectModel(Kyc.name) private kycModel: Model<KycDocument>,
    @InjectModel(Review.name) private reviewModel: Model<ReviewDocument>,
    @InjectModel(Category.name) private categoryModel: Model<Category>,
    @InjectModel(Product.name) private productModel: Model<ProductDocument>,
    @InjectModel(UserPoints.name) private userPointsModel: Model<UserPoints>,
    @InjectModel(Invoice.name) private invoiceModel: Model<InvoiceDocument>,
    @InjectModel(SubscriptionPlan.name)
    private subscriptionPlanModel: Model<SubscriptionPlanDocument>
  ) {}

  async getDashboardAnalytics(): Promise<DashboardAnalyticsResponseDto> {
    try {
      const now = new Date();

      // Validate current date
      if (isNaN(now.getTime())) {
        throw new Error('Invalid current date');
      }

      // Proper last month calculation to handle year boundaries
      const lastMonth = new Date(now);
      lastMonth.setMonth(lastMonth.getMonth() - 1);

      const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);

      // Get current metrics
      const [
        totalUsers,
        totalUsersLastMonth,
        activeVendors,
        activeVendorsLastMonth,
        totalOrders,
        totalOrdersLastMonth,
        totalRevenue,
        totalRevenueLastMonth,
        recentActivities,
      ] = await Promise.all([
        this.getTotalUsers(),
        this.getTotalUsers(lastMonth),
        this.getActiveVendors(),
        this.getActiveVendors(lastMonth),
        this.getTotalOrders(),
        this.getTotalOrders(lastMonth),
        this.getTotalRevenue(),
        this.getTotalRevenue(lastMonth),
        this.getRecentActivities(last24Hours),
      ]);

      // Helper function to clamp the metric percentage change to not exceed 100%
      const clampMetric = (current: number, previous: number) => {
        let value = current;
        let diff = current - previous;
        let percentChange = previous ? (diff / previous) * 100 : (current > 0 ? 100 : 0);
        // Clamp to +/-100
        if (percentChange > 100) percentChange = 100;
        if (percentChange < -100) percentChange = -100;
        const sign = percentChange > 0 ? "+" : "";
        return {
          value,
          change: `${sign}${Math.round(percentChange)}%`,
          changePeriod: 'from last month',
        };
      };

      // Clamp revenue separately since it may need formatting
      const clampRevenueMetric = (current: number, previous: number) => {
        let value = current;
        let diff = current - previous;
        let percentChange = previous ? (diff / previous) * 100 : (current > 0 ? 100 : 0);
        // Clamp to +/-100
        if (percentChange > 100) percentChange = 100;
        if (percentChange < -100) percentChange = -100;
        const sign = percentChange > 0 ? "+" : "";
        return {
          value,
          change: `${sign}${Math.round(percentChange)}%`,
          changePeriod: 'from last month',
        };
      };

      return {
        totalUsers: clampMetric(totalUsers, totalUsersLastMonth),
        activeVendors: clampMetric(activeVendors, activeVendorsLastMonth),
        totalOrders: clampMetric(totalOrders, totalOrdersLastMonth),
        totalRevenue: clampRevenueMetric(totalRevenue, totalRevenueLastMonth),
        recentActivities,
      };
    } catch (error) {
      this.logger.error('Error in getDashboardAnalytics:', error);

      // Return safe fallback data to prevent dashboard crash
      return {
        totalUsers: { value: 0, change: '+0%', changePeriod: 'from last month' },
        activeVendors: { value: 0, change: '+0%', changePeriod: 'from last month' },
        totalOrders: { value: 0, change: '+0%', changePeriod: 'from last month' },
        totalRevenue: { value: 0, change: '+0%', changePeriod: 'from last month' },
        recentActivities: [],
      };
    }
  }

  private async getTotalUsers(beforeDate?: Date): Promise<number> {
    try {
      const query: Record<string, any> = { status: { $ne: UserStatus.BLOCKED } };

      if (beforeDate && beforeDate instanceof Date && !isNaN(beforeDate.getTime())) {
        query.createdAt = { $lte: beforeDate };
      }

      return await this.userModel.countDocuments(query);
    } catch (error) {
      this.logger.error('Error counting total users:', error);
      return 0; // Return 0 on error to prevent dashboard crash
    }
  }

  private async getActiveVendors(beforeDate?: Date): Promise<number> {
    try {
      // Optimized: Use aggregation pipeline to join collections in single query
      const pipeline: any[] = [
        {
          $match: {
            status: VendorStatus.ACTIVE,
          },
        },
        {
          $lookup: {
            from: 'users',
            localField: 'userId',
            foreignField: '_id',
            as: 'user',
          },
        },
        {
          $match: {
            'user.status': { $ne: UserStatus.BLOCKED },
            'user.roles': { $in: [UserRole.VENDOR] },
          },
        },
      ];

      // Add date filter if provided
      if (beforeDate && beforeDate instanceof Date && !isNaN(beforeDate.getTime())) {
        pipeline.push({
          $match: {
            createdAt: { $lte: beforeDate },
          },
        });
      }

      pipeline.push({ $count: 'total' });

      const result = await this.vendorModel.aggregate(pipeline);
      return result.length > 0 ? result[0].total || 0 : 0;
    } catch (error) {
      this.logger.error('Error counting active vendors:', error);
      return 0; // Return 0 on error to prevent dashboard crash
    }
  }

  private async getTotalOrders(beforeDate?: Date): Promise<number> {
    try {
      const query: Record<string, any> = {};

      if (beforeDate && beforeDate instanceof Date && !isNaN(beforeDate.getTime())) {
        query.createdAt = { $lte: beforeDate };
      }

      return await this.orderModel.countDocuments(query);
    } catch (error) {
      this.logger.error('Error counting total orders:', error);
      return 0; // Return 0 on error to prevent dashboard crash
    }
  }

  private async getTotalRevenue(beforeDate?: Date): Promise<number> {
    try {
      const matchStage: Record<string, any> = {
        // Include ALL revenue-generating statuses including CREATED (based on your data)
        orderStatus: {
          $in: [
            OrderStatus.CREATED, // Added - your orders with "created" status have revenue
            OrderStatus.CONFIRMED,
            OrderStatus.DELIVERED,
            OrderStatus.COMPLETED,
            OrderStatus.PACKING,
            OrderStatus.PICKING,
            OrderStatus.SHIPPING,
            OrderStatus.DELIVERING,
          ],
        },
        // Ensure totals.totalPayableCents exists and is greater than 0
        'totals.totalPayableCents': { $gt: 0 },
      };

      if (beforeDate && beforeDate instanceof Date && !isNaN(beforeDate.getTime())) {
        matchStage.createdAt = { $lte: beforeDate };
      }

      const result = await this.orderModel.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$totals.totalPayableCents' },
          },
        },
      ]);

      // Convert from cents to currency units (divide by 100)
      const totalCents = result.length > 0 ? result[0].totalRevenue || 0 : 0;
      return Math.max(0, totalCents / 100); // Ensure non-negative
    } catch (error) {
      this.logger.error('Error calculating total revenue:', error);
      return 0; // Return 0 on error to prevent dashboard crash
    }
  }

  private async getRecentActivities(since: Date): Promise<RecentActivityDto[]> {
    const activities: RecentActivityDto[] = [];

    try {
      // Validate the 'since' date
      if (!since || isNaN(since.getTime())) {
        this.logger.warn('Invalid since date provided for recent activities');
        return [];
      }

      // Log the time range for debugging
      this.logger.debug(`Fetching recent activities since: ${since.toISOString()}`);

      // Recent vendor registrations (users with VENDOR role)
      const recentVendors = await this.userModel
        .find({
          roles: { $in: [UserRole.VENDOR] },
          createdAt: { $gte: since },
        })
        .sort({ createdAt: -1 })
        .limit(3)
        .lean<(User & { createdAt: Date; updatedAt: Date })[]>(); // Properly type the lean result as array

      recentVendors.forEach((vendor: User & { createdAt: Date; updatedAt: Date }) => {
        if (vendor.createdAt) {
          activities.push({
            description: 'New vendor registered',
            timeAgo: this.getTimeAgo(vendor.createdAt),
            type: 'vendor_registration',
          });
        }
      });

      // Recent completed orders (multiple statuses for better coverage)
      const recentOrders = await this.orderModel
        .find({
          orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          $or: [{ deliveredAt: { $gte: since } }, { updatedAt: { $gte: since } }],
        })
        .sort({ updatedAt: -1 })
        .limit(3)
        .lean<(Order & { createdAt: Date; updatedAt: Date })[]>();

      recentOrders.forEach((order: Order & { createdAt: Date; updatedAt: Date }) => {
        const relevantDate = order.updatedAt || order.createdAt;
        if (relevantDate) {
          activities.push({
            description: `Order #${order.orderNumber} completed`,
            timeAgo: this.getTimeAgo(relevantDate),
            type: 'order_completion',
          });
        }
      });

      // Recent KYC submissions
      const recentKyc = await this.kycModel
        .find({
          createdAt: { $gte: since },
        })
        .sort({ createdAt: -1 })
        .limit(3)
        .lean<(Kyc & { createdAt: Date; updatedAt: Date })[]>();

      recentKyc.forEach((kyc: Kyc & { createdAt: Date; updatedAt: Date }) => {
        if (kyc.createdAt) {
          activities.push({
            description: 'KYC documents submitted',
            timeAgo: this.getTimeAgo(kyc.createdAt),
            type: 'kyc_submission',
          });
        }
      });

      // Recent user registrations (CLIENT role)
      const recentUsers = await this.userModel
        .find({
          roles: { $in: [UserRole.CLIENT] },
          createdAt: { $gte: since },
        })
        .sort({ createdAt: -1 })
        .limit(3)
        .lean<(User & { createdAt: Date; updatedAt: Date })[]>();

      recentUsers.forEach((user: User & { createdAt: Date; updatedAt: Date }) => {
        if (user.createdAt) {
          activities.push({
            description: 'New user registered',
            timeAgo: this.getTimeAgo(user.createdAt),
            type: 'user_registration',
          });
        }
      });

      // Recent orders created (not just completed) - This is what shows in your current response
      const recentNewOrders = await this.orderModel
        .find({
          orderStatus: { $in: [OrderStatus.CREATED, OrderStatus.CONFIRMED] },
          createdAt: { $gte: since },
        })
        .sort({ createdAt: -1 })
        .limit(2)
        .lean<(Order & { createdAt: Date; updatedAt: Date })[]>();

      recentNewOrders.forEach((order: Order & { createdAt: Date; updatedAt: Date }) => {
        if (order.createdAt) {
          activities.push({
            description: `New order #${order.orderNumber} placed`,
            timeAgo: this.getTimeAgo(order.createdAt),
            type: 'order_created',
          });
        }
      });

      // Sort all activities by actual timestamp (most recent first)
      const sortedActivities = activities
        .map((activity) => {
          const timestamp = this.parseTimeAgoToTimestamp(activity.timeAgo, since);
          return { ...activity, sortKey: timestamp };
        })
        .sort((a, b) => b.sortKey - a.sortKey)
        .slice(0, 8);

      this.logger.debug(`Found ${sortedActivities.length} recent activities`);

      // Remove the temporary sort key
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      return sortedActivities.map(({ sortKey, ...activity }) => activity);
    } catch (error) {
      this.logger.error('Error fetching recent activities:', error);
      return [];
    }
  }

  private calculateMetric(current: number, previous: number): MetricDto {
    try {
      // Validate inputs
      const currentVal = Math.max(0, Math.floor(current || 0));
      const previousVal = Math.max(0, Math.floor(previous || 0));

      let change = 0;
      let changeStr = '+0%';

      if (previousVal > 0) {
        change = ((currentVal - previousVal) / previousVal) * 100;
        // Cap extreme percentage changes for display
        const cappedChange = Math.max(-999, Math.min(999, Math.round(change)));
        changeStr = cappedChange >= 0 ? `+${cappedChange}%` : `${cappedChange}%`;
      } else if (currentVal > 0 && previousVal === 0) {
        // If we had 0 before and now have some, it's 100% increase
        changeStr = '+100%';
      }

      return {
        value: currentVal,
        change: changeStr,
        changePeriod: 'from last month',
      };
    } catch (error) {
      this.logger.error('Error calculating metric:', error);
      return {
        value: Math.max(0, Math.floor(current || 0)),
        change: '+0%',
        changePeriod: 'from last month',
      };
    }
  }

  private calculateRevenueMetric(current: number, previous: number): MetricDto {
    try {
      // Validate inputs
      const currentVal = Math.max(0, current || 0);
      const previousVal = Math.max(0, previous || 0);

      let change = 0;
      let changeStr = '+0%';

      if (previousVal > 0) {
        change = ((currentVal - previousVal) / previousVal) * 100;
        // Cap extreme percentage changes for display
        const cappedChange = Math.max(-999, Math.min(999, Math.round(change)));
        changeStr = cappedChange >= 0 ? `+${cappedChange}%` : `${cappedChange}%`;
      } else if (currentVal > 0 && previousVal === 0) {
        // If we had 0 revenue before and now have some, it's 100% increase
        changeStr = '+100%';
      }

      return {
        value: Math.round(currentVal * 100) / 100, // Round to 2 decimal places
        change: changeStr,
        changePeriod: 'from last month',
      };
    } catch (error) {
      this.logger.error('Error calculating revenue metric:', error);
      return {
        value: Math.max(0, Math.round((current || 0) * 100) / 100),
        change: '+0%',
        changePeriod: 'from last month',
      };
    }
  }

  private getTimeAgo(date: Date): string {
    try {
      if (!date || isNaN(date.getTime())) {
        return 'Unknown time';
      }

      const now = new Date();
      const diffMs = now.getTime() - date.getTime();

      // Handle future dates
      if (diffMs < 0) {
        return 'Just now';
      }

      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      const diffMinutes = Math.floor(diffMs / (1000 * 60));
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      if (diffDays >= 1) {
        return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
      } else if (diffHours >= 1) {
        return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
      } else if (diffMinutes >= 1) {
        return `${diffMinutes} minute${diffMinutes > 1 ? 's' : ''} ago`;
      } else {
        return 'Just now';
      }
    } catch (error) {
      this.logger.error('Error calculating time ago:', error);
      return 'Unknown time';
    }
  }

  private parseTimeAgo(timeAgo: string): number {
    if (timeAgo === 'Just now') return 0;
    if (timeAgo === 'Unknown time') return Number.MAX_SAFE_INTEGER; // Sort unknown times last

    const match = timeAgo.match(/(\d+)\s+(day|hour|minute)s?\s+ago/);
    if (!match) return 0;

    const value = parseInt(match[1]);
    const unit = match[2];

    // Convert everything to minutes for comparison
    switch (unit) {
      case 'day':
        return value * 24 * 60; // days to minutes
      case 'hour':
        return value * 60; // hours to minutes
      case 'minute':
        return value; // already in minutes
      default:
        return 0;
    }
  }

  private parseTimeAgoToTimestamp(timeAgo: string, baseDate: Date): number {
    if (timeAgo === 'Just now') return Date.now();
    if (timeAgo === 'Unknown time') return baseDate.getTime();

    // Updated regex to handle days, hours, and minutes
    const match = timeAgo.match(/(\d+)\s+(day|hour|minute)s?\s+ago/);
    if (!match) return baseDate.getTime();

    const value = parseInt(match[1]);
    const unit = match[2];

    let millisecondsAgo = 0;
    switch (unit) {
      case 'day':
        millisecondsAgo = value * 24 * 60 * 60 * 1000;
        break;
      case 'hour':
        millisecondsAgo = value * 60 * 60 * 1000;
        break;
      case 'minute':
        millisecondsAgo = value * 60 * 1000;
        break;
      default:
        return baseDate.getTime();
    }

    return Date.now() - millisecondsAgo;
  }

  async getPlatformKpiStats(): Promise<PlatformKpiResponseDto> {
    try {
      const now = new Date();
      const lastMonth = new Date(now);
      lastMonth.setMonth(lastMonth.getMonth() - 1);

      // Get all metrics in parallel
      const [
        totalUsers,
        totalUsersLastMonth,
        activeVendors,
        activeVendorsLastMonth,
        totalOrders,
        totalOrdersLastMonth,
        totalRevenue,
        totalRevenueLastMonth,
        averageOrderValue,
        averageOrderValueLastMonth,
        customerRetention,
        customerRetentionLastMonth,
        vendorSatisfaction,
        vendorSatisfactionLastMonth,
        orderCompletionRate,
        orderCompletionRateLastMonth,
      ] = await Promise.all([
        this.getTotalUsers(),
        this.getTotalUsers(lastMonth),
        this.getActiveVendors(),
        this.getActiveVendors(lastMonth),
        this.getTotalOrders(),
        this.getTotalOrders(lastMonth),
        this.getTotalRevenue(),
        this.getTotalRevenue(lastMonth),
        this.getAverageOrderValue(),
        this.getAverageOrderValue(lastMonth),
        this.getCustomerRetention(),
        this.getCustomerRetention(lastMonth),
        this.getVendorSatisfaction(),
        this.getVendorSatisfaction(lastMonth),
        this.getOrderCompletionRate(),
        this.getOrderCompletionRate(lastMonth),
      ]);

      return {
        totalUsers: this.calculateMetric(totalUsers, totalUsersLastMonth),
        activeVendors: this.calculateMetric(activeVendors, activeVendorsLastMonth),
        totalOrders: this.calculateMetric(totalOrders, totalOrdersLastMonth),
        revenue: this.calculateRevenueMetric(totalRevenue, totalRevenueLastMonth),
        averageOrderValue: this.calculateRevenueMetric(
          averageOrderValue,
          averageOrderValueLastMonth
        ),
        customerRetention: this.calculatePercentageMetric(
          customerRetention,
          customerRetentionLastMonth
        ),
        vendorSatisfaction: this.calculateRatingMetric(
          vendorSatisfaction,
          vendorSatisfactionLastMonth
        ),
        orderCompletionRate: this.calculatePercentageMetric(
          orderCompletionRate,
          orderCompletionRateLastMonth
        ),
      };
    } catch (error) {
      this.logger.error('Error in getPlatformKpiStats:', error);

      // Return safe fallback data
      return {
        totalUsers: { value: 0, change: '+0%', changePeriod: 'from last month' },
        activeVendors: { value: 0, change: '+0%', changePeriod: 'from last month' },
        totalOrders: { value: 0, change: '+0%', changePeriod: 'from last month' },
        revenue: { value: 0, change: '+0%', changePeriod: 'from last month' },
        averageOrderValue: { value: 0, change: '+0%', changePeriod: 'from last month' },
        customerRetention: { value: 0, change: '+0%', changePeriod: 'from last month' },
        vendorSatisfaction: { value: 0, change: '+0%', changePeriod: 'from last month' },
        orderCompletionRate: { value: 0, change: '+0%', changePeriod: 'from last month' },
      };
    }
  }

  private async getAverageOrderValue(beforeDate?: Date): Promise<number> {
    try {
      const matchStage: Record<string, any> = {
        orderStatus: {
          $in: [
            OrderStatus.CREATED,
            OrderStatus.CONFIRMED,
            OrderStatus.DELIVERED,
            OrderStatus.COMPLETED,
            OrderStatus.PACKING,
            OrderStatus.PICKING,
            OrderStatus.SHIPPING,
            OrderStatus.DELIVERING,
          ],
        },
        'totals.totalPayableCents': { $gt: 0 },
      };

      if (beforeDate && beforeDate instanceof Date && !isNaN(beforeDate.getTime())) {
        matchStage.createdAt = { $lte: beforeDate };
      }

      const result = await this.orderModel.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: null,
            averageOrderValue: { $avg: '$totals.totalPayableCents' },
          },
        },
      ]);

      const averageCents = result.length > 0 ? result[0].averageOrderValue || 0 : 0;
      return Math.max(0, averageCents / 100); // Convert from cents to currency units
    } catch (error) {
      this.logger.error('Error calculating average order value:', error);
      return 0;
    }
  }

  private async getCustomerRetention(beforeDate?: Date): Promise<number> {
    try {
      const now = new Date();
      const endDate = beforeDate || now;
      let startDate = new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
      let previousPeriodStart = new Date(endDate.getTime() - 60 * 24 * 60 * 60 * 1000);

      if (beforeDate) {
        startDate = new Date(beforeDate.getTime() - 30 * 24 * 60 * 60 * 1000);
        previousPeriodStart = new Date(beforeDate.getTime() - 60 * 24 * 60 * 60 * 1000);
      }

      // Get users who made orders in the current period
      const currentPeriodUsers = await this.orderModel.distinct('userId', {
        createdAt: { $gte: startDate, $lte: endDate },
        orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
      });

      // Get users who made orders in the previous period
      const previousPeriodUsers = await this.orderModel.distinct('userId', {
        createdAt: { $gte: previousPeriodStart, $lt: startDate },
        orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
      });

      // Calculate retention rate
      const retainedUsers = currentPeriodUsers.filter((userId) =>
        previousPeriodUsers.some((prevUserId) => prevUserId.toString() === userId.toString())
      );

      if (previousPeriodUsers.length === 0) {
        return 0;
      }

      return (retainedUsers.length / previousPeriodUsers.length) * 100;
    } catch (error) {
      this.logger.error('Error calculating customer retention:', error);
      return 0;
    }
  }

  private async getVendorSatisfaction(beforeDate?: Date): Promise<number> {
    try {
      const matchStage: Record<string, any> = {};

      if (beforeDate && beforeDate instanceof Date && !isNaN(beforeDate.getTime())) {
        matchStage.createdAt = { $lte: beforeDate };
      }

      const result = await this.reviewModel.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: null,
            averageRating: { $avg: '$rating' },
          },
        },
      ]);

      return result.length > 0 ? Math.round((result[0].averageRating || 0) * 10) / 10 : 0;
    } catch (error) {
      this.logger.error('Error calculating vendor satisfaction:', error);
      return 0;
    }
  }

  private async getOrderCompletionRate(beforeDate?: Date): Promise<number> {
    try {
      const matchStage: Record<string, any> = {};

      if (beforeDate && beforeDate instanceof Date && !isNaN(beforeDate.getTime())) {
        matchStage.createdAt = { $lte: beforeDate };
      }

      const result = await this.orderModel.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            completedOrders: {
              $sum: {
                $cond: {
                  if: { $in: ['$orderStatus', [OrderStatus.DELIVERED, OrderStatus.COMPLETED]] },
                  then: 1,
                  else: 0,
                },
              },
            },
          },
        },
      ]);

      if (result.length === 0 || result[0].totalOrders === 0) {
        return 0;
      }

      return (result[0].completedOrders / result[0].totalOrders) * 100;
    } catch (error) {
      this.logger.error('Error calculating order completion rate:', error);
      return 0;
    }
  }

  private calculatePercentageMetric(current: number, previous: number): MetricDto {
    try {
      const currentVal = Math.max(0, Math.round((current || 0) * 10) / 10);
      const previousVal = Math.max(0, Math.round((previous || 0) * 10) / 10);

      let change = 0;
      let changeStr = '+0%';

      if (previousVal > 0) {
        change = ((currentVal - previousVal) / previousVal) * 100;
        const cappedChange = Math.max(-999, Math.min(999, Math.round(change)));
        changeStr = cappedChange >= 0 ? `+${cappedChange}%` : `${cappedChange}%`;
      } else if (currentVal > 0 && previousVal === 0) {
        changeStr = '+100%';
      }

      return {
        value: currentVal,
        change: changeStr,
        changePeriod: 'from last month',
      };
    } catch (error) {
      this.logger.error('Error calculating percentage metric:', error);
      return {
        value: Math.max(0, Math.round((current || 0) * 10) / 10),
        change: '+0%',
        changePeriod: 'from last month',
      };
    }
  }

  private calculateRatingMetric(current: number, previous: number): MetricDto {
    try {
      const currentVal = Math.max(0, Math.round((current || 0) * 10) / 10);
      const previousVal = Math.max(0, Math.round((previous || 0) * 10) / 10);

      let change = 0;
      let changeStr = '+0%';

      if (previousVal > 0) {
        change = ((currentVal - previousVal) / previousVal) * 100;
        const cappedChange = Math.max(-999, Math.min(999, Math.round(change)));
        changeStr = cappedChange >= 0 ? `+${cappedChange}%` : `${cappedChange}%`;
      } else if (currentVal > 0 && previousVal === 0) {
        changeStr = '+100%';
      }

      return {
        value: currentVal,
        change: changeStr,
        changePeriod: 'from last month',
      };
    } catch (error) {
      this.logger.error('Error calculating rating metric:', error);
      return {
        value: Math.max(0, Math.round((current || 0) * 10) / 10),
        change: '+0%',
        changePeriod: 'from last month',
      };
    }
  }

  async getCombinedAnalytics(range?: string): Promise<CombinedAnalyticsResponseDto> {
    try {
      const now = new Date();
      const lastMonth = new Date(now);
      lastMonth.setMonth(lastMonth.getMonth() - 1);

      // Get all metrics in parallel
      const [
        totalUsers,
        totalUsersLastMonth,
        activeVendors,
        activeVendorsLastMonth,
        totalOrders,
        totalOrdersLastMonth,
        totalRevenue,
        totalRevenueLastMonth,
        averageOrderValue,
        averageOrderValueLastMonth,
        customerRetention,
        customerRetentionLastMonth,
        vendorSatisfaction,
        vendorSatisfactionLastMonth,
        orderCompletionRate,
        orderCompletionRateLastMonth,
        salesTrends,
        topCategory,
        peakHour,
        customerSatisfaction,
      ] = await Promise.all([
        this.getTotalUsers(),
        this.getTotalUsers(lastMonth),
        this.getActiveVendors(),
        this.getActiveVendors(lastMonth),
        this.getTotalOrders(),
        this.getTotalOrders(lastMonth),
        this.getTotalRevenue(),
        this.getTotalRevenue(lastMonth),
        this.getAverageOrderValue(),
        this.getAverageOrderValue(lastMonth),
        this.getCustomerRetention(),
        this.getCustomerRetention(lastMonth),
        this.getVendorSatisfaction(),
        this.getVendorSatisfaction(lastMonth),
        this.getOrderCompletionRate(),
        this.getOrderCompletionRate(lastMonth),
        this.getSalesTrends(range),
        this.getTopCategory(),
        this.getPeakHour(),
        this.getCustomerSatisfaction(),
      ]);

      return {
        totalUsers: this.calculateMetric(totalUsers, totalUsersLastMonth),
        activeVendors: this.calculateMetric(activeVendors, activeVendorsLastMonth),
        totalOrders: this.calculateMetric(totalOrders, totalOrdersLastMonth),
        revenue: this.calculateRevenueMetric(totalRevenue, totalRevenueLastMonth),
        averageOrderValue: this.calculateRevenueMetric(
          averageOrderValue,
          averageOrderValueLastMonth
        ),
        customerRetention: this.calculatePercentageMetric(
          customerRetention,
          customerRetentionLastMonth
        ),
        vendorSatisfaction: this.calculateRatingMetric(
          vendorSatisfaction,
          vendorSatisfactionLastMonth
        ),
        orderCompletionRate: this.calculatePercentageMetric(
          orderCompletionRate,
          orderCompletionRateLastMonth
        ),
        salesTrends,
        topCategory,
        peakHour,
        customerSatisfaction,
      };
    } catch (error) {
      this.logger.error('Error in getCombinedAnalytics:', error);
      return {
        totalUsers: { value: 0, change: '+0%', changePeriod: 'from last month' },
        activeVendors: { value: 0, change: '+0%', changePeriod: 'from last month' },
        totalOrders: { value: 0, change: '+0%', changePeriod: 'from last month' },
        revenue: { value: 0, change: '+0%', changePeriod: 'from last month' },
        averageOrderValue: { value: 0, change: '+0%', changePeriod: 'from last month' },
        customerRetention: { value: 0, change: '+0%', changePeriod: 'from last month' },
        vendorSatisfaction: { value: 0, change: '+0%', changePeriod: 'from last month' },
        orderCompletionRate: { value: 0, change: '+0%', changePeriod: 'from last month' },
        salesTrends: [],
        topCategory: { categoryName: '', orderCount: 0, description: 'orders this month' },
        peakHour: { timeRange: '', percentage: 0, description: 'of daily orders' },
        customerSatisfaction: { averageRating: 0, description: 'out of 5 stars' },
      };
    }
  }

  private async getSalesTrends(range?: string): Promise<SalesTrendPointDto[]> {
    try {
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const salesTrends: SalesTrendPointDto[] = [];
      const now = new Date();
      
      // Get last 6 months
      for (let i = 5; i >= 0; i--) {
        const targetDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthIndex = targetDate.getMonth();
        const monthName = monthNames[monthIndex];
        
        const monthStart = new Date(targetDate.getFullYear(), targetDate.getMonth(), 1);
        const monthEnd = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 0, 23, 59, 59, 999);

        const [revenueResult, ordersCount] = await Promise.all([
          this.orderModel.aggregate([
            {
              $match: {
                createdAt: { $gte: monthStart, $lte: monthEnd },
                orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
                'totals.totalPayableCents': { $gt: 0 },
              },
            },
            {
              $group: {
                _id: null,
                totalRevenue: { $sum: '$totals.totalPayableCents' },
              },
            },
          ]),
          this.orderModel.countDocuments({
            createdAt: { $gte: monthStart, $lte: monthEnd },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          }),
        ]);

        const revenue = revenueResult.length > 0 ? (revenueResult[0].totalRevenue || 0) / 100 : 0;

        salesTrends.push({
          month: monthName,
          revenue: Math.round(revenue * 100) / 100,
          orders: ordersCount,
        });
      }

      return salesTrends;
    } catch (error) {
      this.logger.error('Error getting sales trends:', error);
      return [];
    }
  }

  private async getTopCategory(): Promise<TopCategoryDto> {
    try {
      const result = await this.orderModel.aggregate([
        {
          $match: {
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $unwind: '$items',
        },
        {
          $lookup: {
            from: 'products',
            localField: 'items.productId',
            foreignField: '_id',
            as: 'product',
          },
        },
        {
          $unwind: '$product',
        },
        {
          $lookup: {
            from: 'categories',
            localField: 'product.categoryId',
            foreignField: '_id',
            as: 'category',
          },
        },
        {
          $unwind: '$category',
        },
        {
          $group: {
            _id: '$category._id',
            categoryName: { $first: '$category.title' },
            orderCount: { $sum: 1 },
          },
        },
        {
          $sort: { orderCount: -1 },
        },
        {
          $limit: 1,
        },
      ]);

      if (result.length > 0) {
        return {
          categoryName: result[0].categoryName || '',
          orderCount: result[0].orderCount || 0,
          description: 'orders this month',
        };
      }

      return { categoryName: '', orderCount: 0, description: 'orders this month' };
    } catch (error) {
      this.logger.error('Error getting top category:', error);
      return { categoryName: '', orderCount: 0, description: 'orders this month' };
    }
  }

  private async getPeakHour(): Promise<PeakHourDto> {
    try {
      const result = await this.orderModel.aggregate([
        {
          $match: {
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $group: {
            _id: { $hour: '$createdAt' },
            orderCount: { $sum: 1 },
          },
        },
        {
          $sort: { orderCount: -1 },
        },
        {
          $limit: 1,
        },
      ]);

      if (result.length > 0) {
        const hour = result[0]._id;
        const endHour = hour + 2;
        const totalOrders = await this.orderModel.countDocuments({
          orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
        });

        const percentage =
          totalOrders > 0 ? Math.round((result[0].orderCount / totalOrders) * 100) : 0;

        const formatHour = (h: number) => {
          const period = h >= 12 ? 'PM' : 'AM';
          const displayHour = h === 0 ? 12 : h > 12 ? h - 12 : h;
          return `${displayHour}:00 ${period}`;
        };

        return {
          timeRange: `${formatHour(hour)} - ${formatHour(endHour % 24)}`,
          percentage,
          description: 'of daily orders',
        };
      }

      return { timeRange: '', percentage: 0, description: 'of daily orders' };
    } catch (error) {
      this.logger.error('Error getting peak hour:', error);
      return { timeRange: '', percentage: 0, description: 'of daily orders' };
    }
  }

  private async getCustomerSatisfaction(): Promise<CustomerSatisfactionDto> {
    try {
      const result = await this.reviewModel.aggregate([
        {
          $group: {
            _id: null,
            averageRating: { $avg: '$rating' },
          },
        },
      ]);

      const averageRating =
        result.length > 0 ? Math.round((result[0].averageRating || 0) * 10) / 10 : 0;

      return {
        averageRating,
        description: 'out of 5 stars',
      };
    } catch (error) {
      this.logger.error('Error getting customer satisfaction:', error);
      return { averageRating: 0, description: 'out of 5 stars' };
    }
  }

  async getVendorAnalytics(): Promise<VendorAnalyticsResponseDto> {
    try {
      const now = new Date();
      const lastMonth = new Date(now);
      lastMonth.setMonth(lastMonth.getMonth() - 1);

      // Get ALL vendors with their total revenue (all time)
      const vendorRevenueData = await this.vendorModel.aggregate([
        {
          $lookup: {
            from: 'orders',
            let: { vendorId: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$vendorId', '$$vendorId'] },
                  orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
                  'totals.totalPayableCents': { $gt: 0 },
                },
              },
              {
                $group: {
                  _id: null,
                  totalRevenue: { $sum: '$totals.totalPayableCents' },
                },
              },
            ],
            as: 'orderStats',
          },
        },
        {
          $addFields: {
            totalRevenue: {
              $ifNull: [{ $arrayElemAt: ['$orderStats.totalRevenue', 0] }, 0],
            },
          },
        },
        {
          $project: {
            _id: 1,
            title: 1,
            arabicTitle: 1,
            totalRevenue: 1,
          },
        },
        { $sort: { totalRevenue: -1 } },
        { $limit: 5 },
      ]);

      const vendorRevenueComparison: VendorRevenueDto[] = vendorRevenueData.map((vendor) => ({
        vendorName: vendor.title || vendor.arabicTitle || 'unknown vendor',
        revenue: Math.round((vendor.totalRevenue || 0) / 100),
      }));

      // Get ALL vendors with their current month revenue, then month-over-month comparison
      const topVendors = await this.vendorModel.aggregate([
        {
          $lookup: {
            from: 'orders',
            let: { vendorId: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$vendorId', '$$vendorId'] },
                  orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
                  'totals.totalPayableCents': { $gt: 0 },
                },
              },
              {
                $group: {
                  _id: null,
                  currentRevenue: { $sum: '$totals.totalPayableCents' },
                },
              },
            ],
            as: 'orderStats',
          },
        },
        {
          $addFields: {
            currentRevenue: {
              $ifNull: [{ $arrayElemAt: ['$orderStats.currentRevenue', 0] }, 0],
            },
          },
        },
        {
          $project: {
            _id: 1,
            title: 1,
            arabicTitle: 1,
            currentRevenue: 1,
          },
        },
        { $sort: { currentRevenue: -1 } },
        { $limit: 10 },
      ]);

      // For all these top vendors, fetch their previous month revenue
      const topPerformingVendors: TopPerformingVendorDto[] = [];
      for (let i = 0; i < topVendors.length; i++) {
        const vendor = topVendors[i];
        const previousMonthRevenueAgg = await this.orderModel.aggregate([
          {
            $match: {
              vendorId: vendor._id,
              createdAt: { $lt: lastMonth },
              orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
              'totals.totalPayableCents': { $gt: 0 },
            },
          },
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: '$totals.totalPayableCents' },
            },
          },
        ]);
        const currentRevenue = (vendor.currentRevenue || 0) / 100;
        const prevRevenue = previousMonthRevenueAgg.length > 0 ? previousMonthRevenueAgg[0].totalRevenue / 100 : 0;

        let change = '+0%';
        if (prevRevenue > 0) {
          const percentageChange = ((currentRevenue - prevRevenue) / prevRevenue) * 100;
          change = `${percentageChange >= 0 ? '+' : ''}${Math.round(percentageChange * 10) / 10}%`;
        } else if (currentRevenue > 0) {
          change = '+100%';
        }

        topPerformingVendors.push({
          rank: i + 1,
          vendorName: vendor.title || vendor.arabicTitle || '',
          revenue: Math.round(currentRevenue),
          change,
        });
      }

      return {
        vendorRevenueComparison,
        topPerformingVendors,
      };
    } catch (error) {
      this.logger.error('Error in getVendorAnalytics:', error);
      return {
        vendorRevenueComparison: [],
        topPerformingVendors: [],
      };
    }
  }

  async getProductAnalytics(): Promise<ProductAnalyticsResponseDto> {
    try {
      // Get category distribution
      const categoryData = await this.orderModel.aggregate([
        {
          $match: {
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $unwind: '$items',
        },
        {
          $match: {
            'items.categoryId': { $exists: true, $ne: null },
          },
        },
        {
          $lookup: {
            from: 'categories',
            localField: 'items.categoryId',
            foreignField: '_id',
            as: 'category',
          },
        },
        {
          $unwind: {
            path: '$category',
            preserveNullAndEmptyArrays: false,
          },
        },
        {
          $match: {
            'category._id': { $exists: true, $ne: null },
            'category.title': { $exists: true, $ne: null },
          },
        },
        {
          $group: {
            _id: '$items.categoryId',
            categoryName: { $first: '$category.title' },
            orderCount: { $sum: '$items.quantity' },
          },
        },
        {
          $sort: { orderCount: -1 },
        },
      ]);

      // Calculate total orders and percentages
      const totalOrders = categoryData.reduce((sum, cat) => sum + cat.orderCount, 0);

      const categoryDistribution: CategoryDistributionDto[] = categoryData.map((cat) => ({
        categoryName: cat.categoryName || '',
        orderCount: cat.orderCount,
        percentage: totalOrders > 0 ? Math.round((cat.orderCount / totalOrders) * 100) : 0,
      }));

      // Category performance uses the same data as distribution
      const categoryPerformance: CategoryPerformanceDto[] = categoryDistribution.map((cat) => ({
        categoryName: cat.categoryName,
        orderCount: cat.orderCount,
        percentage: cat.percentage,
      }));

      // Get top performing products
      const now = new Date();
      const lastMonth = new Date(now);
      lastMonth.setMonth(lastMonth.getMonth() - 1);

      const topProductsData = await this.orderModel.aggregate([
        {
          $match: {
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $unwind: '$items',
        },
        {
          $lookup: {
            from: 'products',
            localField: 'items.productId',
            foreignField: '_id',
            as: 'product',
          },
        },
        {
          $unwind: '$product',
        },
        {
          $group: {
            _id: '$items.productId',
            productName: { $first: '$product.title' },
            currentOrderCount: { $sum: '$items.quantity' },
          },
        },
        {
          $sort: { currentOrderCount: -1 },
        },
        {
          $limit: 10,
        },
      ]);

      const topPerformingProducts: TopProductDto[] = [];
      for (const product of topProductsData) {
        const previousMonthCount = await this.orderModel.aggregate([
          {
            $match: {
              orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
              'items.productId': product._id,
              createdAt: { $lt: lastMonth },
            },
          },
          {
            $unwind: '$items',
          },
          {
            $match: {
              'items.productId': product._id,
            },
          },
          {
            $group: {
              _id: null,
              orderCount: { $sum: '$items.quantity' },
            },
          },
        ]);

        const currentCount = product.currentOrderCount;
        const prevCount = previousMonthCount.length > 0 ? previousMonthCount[0].orderCount : 0;

        let change = '+0%';
        if (prevCount > 0) {
          const percentageChange = ((currentCount - prevCount) / prevCount) * 100;
          change = `${percentageChange >= 0 ? '+' : ''}${Math.round(percentageChange * 10) / 10}%`;
        } else if (currentCount > 0) {
          change = '+100%';
        }

        topPerformingProducts.push({
          productName: product.productName || '',
          orderCount: currentCount,
          change,
        });
      }

      return {
        categoryDistribution,
        categoryPerformance,
        topPerformingProducts,
      };
    } catch (error) {
      this.logger.error('Error in getProductAnalytics:', error);
      return {
        categoryDistribution: [],
        categoryPerformance: [],
        topPerformingProducts: [],
      };
    }
  }

  async getCustomerEngagement(): Promise<CustomerEngagementResponseDto> {
    try {
      const now = new Date();
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);

      const lastWeek = new Date(now);
      lastWeek.setDate(lastWeek.getDate() - 7);

      const lastMonth = new Date(now);
      lastMonth.setMonth(lastMonth.getMonth() - 1);

      // Daily Active Users
      const todayOrders = await this.orderModel.countDocuments({
        createdAt: { $gte: new Date(now.setHours(0, 0, 0, 0)) },
      });
      const yesterdayOrders = await this.orderModel.countDocuments({
        createdAt: {
          $gte: new Date(yesterday.setHours(0, 0, 0, 0)),
          $lt: new Date(yesterday.setHours(23, 59, 59, 999)),
        },
      });

      const dauChange =
        yesterdayOrders > 0
          ? Math.round(((todayOrders - yesterdayOrders) / yesterdayOrders) * 100)
          : 0;

      // Session Duration (estimated from orders)
      const avgOrdersToday = todayOrders > 0 ? todayOrders : 1;
      const sessionDuration = Math.round(avgOrdersToday * 0.25 * 10) / 10; // Rough estimate
      const sessionChange = 5;

      // Return Rate (users with multiple orders in last month)
      const uniqueUsersLastMonth = await this.orderModel.distinct('userId', {
        createdAt: { $gte: lastMonth },
      });
      const usersWithMultipleOrders = await this.orderModel.aggregate([
        {
          $match: {
            createdAt: { $gte: lastMonth },
          },
        },
        {
          $group: {
            _id: '$userId',
            orderCount: { $sum: 1 },
          },
        },
        {
          $match: {
            orderCount: { $gt: 1 },
          },
        },
      ]);
      const returnRate =
        uniqueUsersLastMonth.length > 0
          ? Math.round((usersWithMultipleOrders.length / uniqueUsersLastMonth.length) * 100 * 10) /
            10
          : 0;

      // App Rating from reviews
      const appRatingResult = await this.reviewModel.aggregate([
        {
          $group: {
            _id: null,
            averageRating: { $avg: '$rating' },
          },
        },
      ]);
      const appRating =
        appRatingResult.length > 0
          ? Math.round((appRatingResult[0].averageRating || 0) * 10) / 10
          : 0;
      const ratingChange = '+0.1';

      // Weekly Engagement Trends
      const weekDays = [
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
        'Friday',
        'Saturday',
        'Sunday',
      ];
      const weeklyTrends = [];
      for (let i = 6; i >= 0; i--) {
        const dayStart = new Date(now);
        dayStart.setDate(dayStart.getDate() - i);
        dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(dayStart);
        dayEnd.setHours(23, 59, 59, 999);

        const dayOrders = await this.orderModel.countDocuments({
          createdAt: { $gte: dayStart, $lte: dayEnd },
        });

        // Estimate engagement rate based on orders
        const engagementRate = Math.round((dayOrders / 100) * 2 * 10) / 10;
        const activeUsers = Math.round(dayOrders * 1.2);

        weeklyTrends.push({
          day: weekDays[6 - i],
          engagementRate: Math.min(engagementRate, 100),
          activeUsers,
        });
      }

      // Loyalty Program Engagement
      const loyaltyUsers = await this.userPointsModel.find({}).lean();
      const activeLoyaltyMembers = loyaltyUsers.length;
      const totalPointsRedeemed = loyaltyUsers.reduce(
        (sum, user) => sum + (user.totalRedeemed || 0),
        0
      );
      const averagePointsPerUser =
        activeLoyaltyMembers > 0 ? Math.round(totalPointsRedeemed / activeLoyaltyMembers) : 0;
      const totalPointsEarned = loyaltyUsers.reduce(
        (sum, user) => sum + (user.totalEarned || 0),
        0
      );
      const redemptionRate =
        totalPointsEarned > 0 ? Math.round((totalPointsRedeemed / totalPointsEarned) * 100) : 0;

      return {
        dailyActiveUsers: {
          value: todayOrders,
          change: `${dauChange >= 0 ? '+' : ''}${dauChange}%`,
          changePeriod: 'from yesterday',
        },
        sessionDuration: {
          value: sessionDuration,
          change: `+${sessionChange}%`,
          changePeriod: 'this week',
        },
        returnRate: {
          value: returnRate,
          change: '+3%',
          changePeriod: 'this month',
        },
        appRating: {
          value: appRating,
          change: ratingChange,
          changePeriod: 'this month',
        },
        weeklyEngagementTrends: weeklyTrends,
        loyaltyProgramEngagement: {
          activeMembers: activeLoyaltyMembers,
          pointsRedeemed: totalPointsRedeemed,
          averagePointsPerUser,
          redemptionRate,
        },
      };
    } catch (error) {
      this.logger.error('Error in getCustomerEngagement:', error);
      return {
        dailyActiveUsers: { value: 0, change: '+0%', changePeriod: 'from yesterday' },
        sessionDuration: { value: 0, change: '+0%', changePeriod: 'this week' },
        returnRate: { value: 0, change: '+0%', changePeriod: 'this month' },
        appRating: { value: 0, change: '+0.0', changePeriod: 'this month' },
        weeklyEngagementTrends: [],
        loyaltyProgramEngagement: {
          activeMembers: 0,
          pointsRedeemed: 0,
          averagePointsPerUser: 0,
          redemptionRate: 0,
        },
      };
    }
  }

  async getVendorDashboard(user: any): Promise<VendorDashboardResponseDto> {
    try {
      // Get vendor ID from user object
      const userId = user._id|| user.id;
      const vendorDoc = await this.vendorModel.findOne({ userId }).select('_id');
      if (!vendorDoc || !vendorDoc._id) {
        throw new Error('Vendor not found');
      }
      const vendorId = vendorDoc._id;
      if (!vendorId) {
        throw new Error('Vendor not found');
      }
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const yesterdayStart = new Date(todayStart);
      yesterdayStart.setDate(yesterdayStart.getDate() - 1);

      // New Orders Today
      const todayOrders = await this.orderModel.countDocuments({
        vendorId,
        createdAt: { $gte: todayStart },
      });
      const yesterdayOrders = await this.orderModel.countDocuments({
        vendorId,
        createdAt: {
          $gte: yesterdayStart,
          $lt: todayStart,
        },
      });
      const newOrdersChange =
        yesterdayOrders > 0
          ? Math.round(((todayOrders - yesterdayOrders) / yesterdayOrders) * 100)
          : 0;

      // Revenue Today
      const todayRevenueResult = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: todayStart },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$totals.totalPayableCents' },
          },
        },
      ]);
      const todayRevenue =
        todayRevenueResult.length > 0 ? todayRevenueResult[0].totalRevenue / 100 : 0;

      const yesterdayRevenueResult = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: yesterdayStart, $lt: todayStart },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$totals.totalPayableCents' },
          },
        },
      ]);
      const yesterdayRevenue =
        yesterdayRevenueResult.length > 0 ? yesterdayRevenueResult[0].totalRevenue / 100 : 0;
      const revenueChange =
        yesterdayRevenue > 0
          ? Math.round(((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100 * 10) / 10
          : 0;

      // Active Products
      const activeProducts = await this.productModel.countDocuments({
        vendorId,
        isActive: true,
        productStatus: 'active',
      });

      // Monthly Revenue (Last 6 months)
      const monthNames = [
        'Jan',
        'Feb',
        'Mar',
        'Apr',
        'May',
        'Jun',
        'Jul',
        'Aug',
        'Sep',
        'Oct',
        'Nov',
        'Dec',
      ];
      const monthlyRevenue = [];
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();

      // Calculate last 6 months dynamically
      for (let i = 5; i >= 0; i--) {
        const targetDate = new Date(currentYear, currentMonth - i, 1);
        const monthIndex = targetDate.getMonth();
        const monthYear = targetDate.getFullYear();
        const monthStart = new Date(monthYear, monthIndex, 1, 0, 0, 0, 0);
        const monthEnd = new Date(monthYear, monthIndex + 1, 0, 23, 59, 59, 999);

        const monthRevenueResult = await this.orderModel.aggregate([
          {
            $match: {
              vendorId,
              createdAt: { $gte: monthStart, $lte: monthEnd },
              orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
              'totals.totalPayableCents': { $gt: 0 },
            },
          },
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: '$totals.totalPayableCents' },
            },
          },
        ]);

        const monthRevenue =
          monthRevenueResult.length > 0 ? monthRevenueResult[0].totalRevenue / 100 : 0;
        monthlyRevenue.push({
          month: monthNames[monthIndex],
          revenue: Math.round(monthRevenue),
        });
      }

      // Top Selling Products
      const topProductsResult = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $unwind: '$items',
        },
        {
          $lookup: {
            from: 'products',
            localField: 'items.productId',
            foreignField: '_id',
            as: 'product',
          },
        },
        {
          $unwind: '$product',
        },
        {
          $group: {
            _id: '$items.productId',
            productName: { $first: '$product.title' },
            salesVolume: { $sum: '$items.quantity' },
          },
        },
        {
          $sort: { salesVolume: -1 },
        },
        {
          $limit: 4,
        },
      ]);

      const topSellingProducts = topProductsResult.map((product) => ({
        productName: product.productName || '',
        salesVolume: product.salesVolume,
      }));

      // Recent Orders
      const recentOrdersResult = await this.orderModel
        .find({
          vendorId,
        })
        .sort({ createdAt: -1 })
        .limit(5)
        .lean();

      const recentOrders = recentOrdersResult.map((order: any) => {
        const itemsCount = order.items ? order.items.length : 0;
        const total =
          order.totals && order.totals.totalPayableCents ? order.totals.totalPayableCents / 100 : 0;
        const timeAgo = this.getTimeAgo(order.createdAt);

        return {
          orderId: `#${order.orderNumber}`,
          customerName: 'Customer', // You may want to lookup customer name from userId
          itemsCount,
          total: Math.round(total * 10) / 10,
          status: order.orderStatus || 'Pending',
          timeAgo,
        };
      });

      // Customer Insights
      // Calculate date ranges for comparison (current period: last 30 days, previous period: 30-60 days ago)
      const thirtyDaysAgo = new Date(todayStart);
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const sixtyDaysAgo = new Date(todayStart);
      sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);

      // Repeat Customers - Current Period (last 30 days)
      const currentRepeatCustomers = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: thirtyDaysAgo },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $group: {
            _id: '$userId',
            orderCount: { $sum: 1 },
          },
        },
        {
          $match: {
            orderCount: { $gt: 1 },
          },
        },
      ]);

      // Repeat Customers - Previous Period (30-60 days ago)
      const previousRepeatCustomers = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: sixtyDaysAgo, $lt: thirtyDaysAgo },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $group: {
            _id: '$userId',
            orderCount: { $sum: 1 },
          },
        },
        {
          $match: {
            orderCount: { $gt: 1 },
          },
        },
      ]);

      const repeatCustomersCount = currentRepeatCustomers.length;
      const previousRepeatCustomersCount = previousRepeatCustomers.length;
      const repeatCustomersChange =
        previousRepeatCustomersCount > 0
          ? Math.round(
              ((repeatCustomersCount - previousRepeatCustomersCount) /
                previousRepeatCustomersCount) *
                100 *
                10
            ) / 10
          : repeatCustomersCount > 0
          ? 100
          : 0;

      // Average Order Value - Current Period
      const currentAvgOrderValueResult = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: thirtyDaysAgo },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $group: {
            _id: null,
            averageValue: { $avg: '$totals.totalPayableCents' },
          },
        },
      ]);
      const currentAverageOrderValue =
        currentAvgOrderValueResult.length > 0
          ? currentAvgOrderValueResult[0].averageValue / 100
          : 0;

      // Average Order Value - Previous Period
      const previousAvgOrderValueResult = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: sixtyDaysAgo, $lt: thirtyDaysAgo },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $group: {
            _id: null,
            averageValue: { $avg: '$totals.totalPayableCents' },
          },
        },
      ]);
      const previousAverageOrderValue =
        previousAvgOrderValueResult.length > 0
          ? previousAvgOrderValueResult[0].averageValue / 100
          : 0;

      const averageOrderValueChange =
        previousAverageOrderValue > 0
          ? Math.round(
              ((currentAverageOrderValue - previousAverageOrderValue) / previousAverageOrderValue) *
                100 *
                10
            ) / 10
          : currentAverageOrderValue > 0
          ? 100
          : 0;

      // Average Rating - Current Period (based on order date)
      const currentRatingsResult = await this.reviewModel.aggregate([
        {
          $lookup: {
            from: 'orders',
            localField: 'orderId',
            foreignField: '_id',
            as: 'order',
          },
        },
        {
          $unwind: '$order',
        },
        {
          $match: {
            'order.vendorId': vendorId,
            'order.createdAt': { $gte: thirtyDaysAgo },
          },
        },
        {
          $group: {
            _id: null,
            averageRating: { $avg: '$rating' },
          },
        },
      ]);
      const currentAverageRating =
        currentRatingsResult.length > 0
          ? Math.round((currentRatingsResult[0].averageRating || 0) * 10) / 10
          : 0;

      // Average Rating - Previous Period (based on order date)
      const previousRatingsResult = await this.reviewModel.aggregate([
        {
          $lookup: {
            from: 'orders',
            localField: 'orderId',
            foreignField: '_id',
            as: 'order',
          },
        },
        {
          $unwind: '$order',
        },
        {
          $match: {
            'order.vendorId': vendorId,
            'order.createdAt': { $gte: sixtyDaysAgo, $lt: thirtyDaysAgo },
          },
        },
        {
          $group: {
            _id: null,
            averageRating: { $avg: '$rating' },
          },
        },
      ]);
      const previousAverageRating =
        previousRatingsResult.length > 0
          ? Math.round((previousRatingsResult[0].averageRating || 0) * 10) / 10
          : 0;

      const averageRatingChange =
        Math.round((currentAverageRating - previousAverageRating) * 10) / 10;

      return {
        newOrders: {
          value: todayOrders,
          change: `${newOrdersChange >= 0 ? '+' : ''}${newOrdersChange}%`,
          period: 'Today',
        },
        revenue: {
          value: Math.round(todayRevenue * 10) / 10,
          change: `${revenueChange >= 0 ? '+' : ''}${revenueChange}%`,
          period: 'Today',
        },
        activeProducts: {
          value: activeProducts,
          change: '+0%',
          period: 'Active',
        },
        monthlyRevenue,
        topSellingProducts,
        recentOrders,
        customerInsights: {
          repeatCustomers: repeatCustomersCount,
          repeatCustomersChange: `${
            repeatCustomersChange >= 0 ? '+' : ''
          }${repeatCustomersChange}%`,
          averageOrderValue: Math.round(currentAverageOrderValue * 100) / 100,
          averageOrderValueChange: `${
            averageOrderValueChange >= 0 ? '+' : ''
          }${averageOrderValueChange}%`,
          averageRating: currentAverageRating,
          averageRatingChange: `${averageRatingChange >= 0 ? '+' : ''}${averageRatingChange}`,
        },
      };
    } catch (error) {
      this.logger.error('Error in getVendorDashboard:', error);
      return {
        newOrders: { value: 0, change: '+0%', period: 'Today' },
        revenue: { value: 0, change: '+0%', period: 'Today' },
        activeProducts: { value: 0, change: '+0%', period: 'Active' },
        monthlyRevenue: [],
        topSellingProducts: [],
        recentOrders: [],
        customerInsights: {
          repeatCustomers: 0,
          repeatCustomersChange: '+0%',
          averageOrderValue: 0,
          averageOrderValueChange: '+0%',
          averageRating: 0,
          averageRatingChange: '+0.0',
        },
      };
    }
  }

  async getVendorSalesAnalytics(
    user: any,
    range: string = 'last_90_days'
  ): Promise<VendorSalesAnalyticsResponseDto> {
    try {
      // Get vendor ID from user object
      const userId = user._id|| user.id;
      const vendorDoc = await this.vendorModel.findOne({ userId }).select('_id');
      if (!vendorDoc || !vendorDoc._id) {
        throw new Error('Vendor not found');
      }
      const vendorId = vendorDoc._id;
      if (!vendorId) {
        throw new Error('Vendor not found');
      }
      const now = new Date();

      // Parse range and calculate date boundaries
      let days = 90; // default
      if (range === 'last_7_days') {
        days = 7;
      } else if (range === 'last_30_days') {
        days = 30;
      } else if (range === 'last_90_days') {
        days = 90;
      }

      const currentPeriodStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - days,
        0,
        0,
        0,
        0
      );
      const currentPeriodEnd = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        23,
        59,
        59,
        999
      );
      const previousPeriodStart = new Date(currentPeriodStart);
      previousPeriodStart.setDate(previousPeriodStart.getDate() - days);
      const previousPeriodEnd = new Date(currentPeriodStart);

      // Total Revenue - Current Period
      const currentRevenueResult = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
            'totals.totalPayableCents': { $gt: 0 },
          },
        },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$totals.totalPayableCents' },
          },
        },
      ]);
      const currentRevenue =
        currentRevenueResult.length > 0 ? currentRevenueResult[0].totalRevenue / 100 : 0;

      // Total Revenue - Previous Period
      const previousRevenueResult = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: previousPeriodStart, $lt: previousPeriodEnd },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
            'totals.totalPayableCents': { $gt: 0 },
          },
        },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$totals.totalPayableCents' },
          },
        },
      ]);
      const previousRevenue =
        previousRevenueResult.length > 0 ? previousRevenueResult[0].totalRevenue / 100 : 0;

      const revenueChange =
        previousRevenue > 0
          ? Math.round(((currentRevenue - previousRevenue) / previousRevenue) * 100 * 10) / 10
          : currentRevenue > 0
          ? 100
          : 0;

      // Total Orders - Current Period
      const currentOrdersCount = await this.orderModel.countDocuments({
        vendorId,
        createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
        orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
      });

      // Total Orders - Previous Period
      const previousOrdersCount = await this.orderModel.countDocuments({
        vendorId,
        createdAt: { $gte: previousPeriodStart, $lt: previousPeriodEnd },
        orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
      });

      const ordersChange =
        previousOrdersCount > 0
          ? Math.round(
              ((currentOrdersCount - previousOrdersCount) / previousOrdersCount) * 100 * 10
            ) / 10
          : currentOrdersCount > 0
          ? 100
          : 0;

      // Average Order Size - Current Period
      const currentAvgOrderSize =
        currentOrdersCount > 0 ? Math.round((currentRevenue / currentOrdersCount) * 100) / 100 : 0;

      // Average Order Size - Previous Period
      const previousAvgOrderSize =
        previousOrdersCount > 0
          ? Math.round((previousRevenue / previousOrdersCount) * 100) / 100
          : 0;

      const avgOrderSizeChange =
        previousAvgOrderSize > 0
          ? Math.round(
              ((currentAvgOrderSize - previousAvgOrderSize) / previousAvgOrderSize) * 100 * 10
            ) / 10
          : currentAvgOrderSize > 0
          ? 100
          : 0;

      // Conversion Rate (orders with confirmed/delivered/completed status vs all orders) - Current Period
      const currentTotalOrders = await this.orderModel.countDocuments({
        vendorId,
        createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
      });

      const currentConversionRate =
        currentTotalOrders > 0
          ? Math.round((currentOrdersCount / currentTotalOrders) * 100 * 10) / 10
          : 0;

      // Conversion Rate - Previous Period
      const previousTotalOrders = await this.orderModel.countDocuments({
        vendorId,
        createdAt: { $gte: previousPeriodStart, $lt: previousPeriodEnd },
      });

      const previousConversionRate =
        previousTotalOrders > 0
          ? Math.round((previousOrdersCount / previousTotalOrders) * 100 * 10) / 10
          : 0;

      const conversionRateChange =
        previousConversionRate > 0
          ? Math.round(
              ((currentConversionRate - previousConversionRate) / previousConversionRate) * 100 * 10
            ) / 10
          : currentConversionRate > 0
          ? 100
          : 0;

      // Order Fulfillment Rate (completed/delivered orders vs all non-cancelled orders) - Current Period
      const currentFulfilledOrders = await this.orderModel.countDocuments({
        vendorId,
        createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
        orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
      });

      const currentNonCancelledOrders = await this.orderModel.countDocuments({
        vendorId,
        createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
        orderStatus: { $nin: [OrderStatus.CANCELLED, OrderStatus.FAILED] },
      });

      const orderFulfillmentRate =
        currentNonCancelledOrders > 0
          ? Math.round((currentFulfilledOrders / currentNonCancelledOrders) * 100 * 10) / 10
          : 0;

      // Average Preparation Time (time from confirmedAt to fulfilledAt) - Current Period
      const preparationTimeResult = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
            confirmedAt: { $exists: true, $ne: null },
            fulfilledAt: { $exists: true, $ne: null },
          },
        },
        {
          $project: {
            preparationTimeMinutes: {
              $divide: [
                { $subtract: ['$fulfilledAt', '$confirmedAt'] },
                1000 * 60, // Convert milliseconds to minutes
              ],
            },
          },
        },
        {
          $group: {
            _id: null,
            avgPreparationTime: { $avg: '$preparationTimeMinutes' },
          },
        },
      ]);

      const avgPreparationTime =
        preparationTimeResult.length > 0
          ? Math.round((preparationTimeResult[0].avgPreparationTime || 0) * 10) / 10
          : 0;

      // Customer Satisfaction (average rating from reviews) - Current Period
      const satisfactionResult = await this.reviewModel.aggregate([
        {
          $lookup: {
            from: 'orders',
            localField: 'orderId',
            foreignField: '_id',
            as: 'order',
          },
        },
        {
          $unwind: '$order',
        },
        {
          $match: {
            'order.vendorId': vendorId,
            'order.createdAt': { $gte: currentPeriodStart, $lte: currentPeriodEnd },
          },
        },
        {
          $group: {
            _id: null,
            averageRating: { $avg: '$rating' },
          },
        },
      ]);

      const customerSatisfaction =
        satisfactionResult.length > 0
          ? Math.round((satisfactionResult[0].averageRating || 0) * 10) / 10
          : 0;

      // On-Time Delivery Rate (orders delivered on or before expected delivery time) - Current Period
      // For simplicity, we'll consider orders delivered as "on-time" if they have deliveredAt
      const onTimeDeliveryOrders = await this.orderModel.countDocuments({
        vendorId,
        createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
        orderStatus: OrderStatus.DELIVERED,
        deliveredAt: { $exists: true, $ne: null },
      });

      const onTimeDeliveryRate =
        currentOrdersCount > 0
          ? Math.round((onTimeDeliveryOrders / currentOrdersCount) * 100 * 10) / 10
          : 0;

      // Performance Trends (daily data for the selected period)
      const performanceTrends: PerformanceTrendPointDto[] = [];
      for (let i = days - 1; i >= 0; i--) {
        const date = new Date(now);
        date.setDate(date.getDate() - i);
        const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
        const dayEnd = new Date(
          date.getFullYear(),
          date.getMonth(),
          date.getDate(),
          23,
          59,
          59,
          999
        );

        const dayOrdersResult = await this.orderModel.aggregate([
          {
            $match: {
              vendorId,
              createdAt: { $gte: dayStart, $lte: dayEnd },
              orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
            },
          },
          {
            $group: {
              _id: null,
              orderCount: { $sum: 1 },
            },
          },
        ]);

        const dayOrderCount = dayOrdersResult.length > 0 ? dayOrdersResult[0].orderCount : 0;

        performanceTrends.push({
          date: date.toISOString().split('T')[0],
          value: dayOrderCount,
        });
      }

      // Real-Time Sales (daily revenue data for the selected period)
      const realTimeSales: RealTimeSalesPointDto[] = [];
      for (let i = days - 1; i >= 0; i--) {
        const date = new Date(now);
        date.setDate(date.getDate() - i);
        const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
        const dayEnd = new Date(
          date.getFullYear(),
          date.getMonth(),
          date.getDate(),
          23,
          59,
          59,
          999
        );

        const daySalesResult = await this.orderModel.aggregate([
          {
            $match: {
              vendorId,
              createdAt: { $gte: dayStart, $lte: dayEnd },
              orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
              'totals.totalPayableCents': { $gt: 0 },
            },
          },
          {
            $group: {
              _id: null,
              totalSales: { $sum: '$totals.totalPayableCents' },
            },
          },
        ]);

        const daySales = daySalesResult.length > 0 ? daySalesResult[0].totalSales / 100 : 0;

        realTimeSales.push({
          date: date.toISOString().split('T')[0],
          sales: Math.round(daySales * 10) / 10,
        });
      }

      // Top Products (top 5 products by quantity sold with revenue and change)
      const topProductsData = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $unwind: '$items',
        },
        {
          $group: {
            _id: '$items.productId',
            productName: { $first: '$items.title' },
            quantitySold: { $sum: '$items.quantity' },
            revenue: { $sum: '$items.finalPriceCents' },
          },
        },
        {
          $sort: { quantitySold: -1 },
        },
        {
          $limit: 5,
        },
      ]);

      const topProducts: VendorTopProductDto[] = [];
      for (const product of topProductsData) {
        // Calculate previous period data for comparison
        const previousPeriodData = await this.orderModel.aggregate([
          {
            $match: {
              vendorId,
              createdAt: { $gte: previousPeriodStart, $lt: previousPeriodEnd },
              orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
              'items.productId': product._id,
            },
          },
          {
            $unwind: '$items',
          },
          {
            $match: {
              'items.productId': product._id,
            },
          },
          {
            $group: {
              _id: null,
              quantitySold: { $sum: '$items.quantity' },
            },
          },
        ]);

        const prevQuantity = previousPeriodData.length > 0 ? previousPeriodData[0].quantitySold : 0;
        const currentQuantity = product.quantitySold;

        const change =
          prevQuantity > 0
            ? Math.round(((currentQuantity - prevQuantity) / prevQuantity) * 100 * 10) / 10
            : currentQuantity > 0
            ? 100
            : 0;

        topProducts.push({
          productName: product.productName || 'Unknown Product',
          quantitySold: product.quantitySold,
          revenue: Math.round(product.revenue / 100),
          change: `${change >= 0 ? '+' : ''}${change}%`,
        });
      }

      // Peak Hours (hourly order distribution from 09:00 to 22:00)
      const peakHoursData = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $group: {
            _id: { $hour: '$createdAt' },
            orderCount: { $sum: 1 },
          },
        },
        {
          $sort: { _id: 1 },
        },
      ]);

      const peakHours: PeakHourPointDto[] = [];
      // Generate hours from 09:00 to 22:00
      for (let hour = 9; hour <= 22; hour++) {
        const hourData = peakHoursData.find((h) => h._id === hour);
        peakHours.push({
          hour: `${hour.toString().padStart(2, '0')}:00`,
          orderCount: hourData ? hourData.orderCount : 0,
        });
      }

      return {
        totalRevenue: {
          value: Math.round(currentRevenue * 10) / 10,
          change: `${revenueChange >= 0 ? '+' : ''}${revenueChange}%`,
        },
        totalOrders: {
          value: currentOrdersCount,
          change: `${ordersChange >= 0 ? '+' : ''}${ordersChange}%`,
        },
        averageOrderSize: {
          value: currentAvgOrderSize,
          change: `${avgOrderSizeChange >= 0 ? '+' : ''}${avgOrderSizeChange}%`,
        },
        conversionRate: {
          value: currentConversionRate,
          change: `${conversionRateChange >= 0 ? '+' : ''}${conversionRateChange}%`,
        },
        orderFulfillmentRate: {
          value: orderFulfillmentRate,
          unit: '%',
        },
        avgPreparationTime: {
          value: avgPreparationTime,
          unit: 'min',
        },
        customerSatisfaction: {
          value: customerSatisfaction,
          unit: 'rating',
        },
        onTimeDelivery: {
          value: onTimeDeliveryRate,
          unit: '%',
        },
        performanceTrends,
        realTimeSales,
        topProducts,
        peakHours,
      };
    } catch (error) {
      this.logger.error('Error in getVendorSalesAnalytics:', error);
      return {
        totalRevenue: { value: 0, change: '+0%' },
        totalOrders: { value: 0, change: '+0%' },
        averageOrderSize: { value: 0, change: '+0%' },
        conversionRate: { value: 0, change: '+0%' },
        orderFulfillmentRate: { value: 0, unit: '%' },
        avgPreparationTime: { value: 0, unit: 'min' },
        customerSatisfaction: { value: 0, unit: 'rating' },
        onTimeDelivery: { value: 0, unit: '%' },
        performanceTrends: [],
        realTimeSales: [],
        topProducts: [],
        peakHours: [],
      };
    }
  }

  async getVendorProductSales(
    user: any,
    range: string = 'last_90_days'
  ): Promise<VendorProductSalesResponseDto> {
    try {
      // Get vendor ID from user object
      const userId = user._id || user.id;
      const vendorDoc = await this.vendorModel.findOne({ userId }).select('_id');
      if (!vendorDoc || !vendorDoc._id) {
        throw new Error('Vendor not found');
      }
      const vendorId = vendorDoc._id;
      const now = new Date();

      // Parse range and calculate date boundaries
      let days = 90; // default
      if (range === 'last_7_days') {
        days = 7;
      } else if (range === 'last_30_days') {
        days = 30;
      } else if (range === 'last_90_days') {
        days = 90;
      }

      const currentPeriodStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - days,
        0,
        0,
        0,
        0
      );
      const currentPeriodEnd = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        23,
        59,
        59,
        999
      );
      const previousPeriodStart = new Date(currentPeriodStart);
      previousPeriodStart.setDate(previousPeriodStart.getDate() - days);
      const previousPeriodEnd = new Date(currentPeriodStart);

      // Get current period product sales
      const currentProductSales = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $unwind: '$items',
        },
        {
          $match: {
            'items.productId': { $exists: true, $ne: null },
          },
        },
        {
          $group: {
            _id: '$items.productId',
            productName: { $first: '$items.title' },
            unitsSold: { $sum: '$items.quantity' },
            revenue: { $sum: '$items.finalPriceCents' },
          },
        },
        {
          $sort: { unitsSold: -1 },
        },
      ]);

      // Get previous period product sales for growth calculation
      const previousProductSales = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: previousPeriodStart, $lt: previousPeriodEnd },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $unwind: '$items',
        },
        {
          $match: {
            'items.productId': { $exists: true, $ne: null },
          },
        },
        {
          $group: {
            _id: '$items.productId',
            revenue: { $sum: '$items.finalPriceCents' },
          },
        },
      ]);

      const previousSalesMap = new Map(
        previousProductSales.map((p: any) => [p._id.toString(), p.revenue])
      );

      // Get product stock status and ratings
      const productIds = currentProductSales.map((p: any) => p._id);
      const products = await this.productModel
        .find({
          _id: { $in: productIds },
          vendorId,
        })
        .lean();

      const productMap = new Map(
        products.map((p: any) => [
          p._id.toString(),
          {
            outOfStock: p.outOfStock || false,
            rating: p.rating || 0,
          },
        ])
      );

      // Get average ratings from reviews
      const ratingsResult = await this.reviewModel.aggregate([
        {
          $match: {
            productId: { $in: productIds },
          },
        },
        {
          $group: {
            _id: '$productId',
            avgRating: { $avg: '$rating' },
          },
        },
      ]);

      const ratingsMap = new Map(ratingsResult.map((r: any) => [r._id.toString(), r.avgRating]));

      // Build response
      const productSales: ProductSalesItemDto[] = currentProductSales.map((current: any) => {
        const productId = current._id.toString();
        const previousRevenue = previousSalesMap.get(productId) || 0;
        const currentRevenue = current.revenue / 100; // Convert from cents to currency units
        const prevRevenue = previousRevenue / 100;

        const growth =
          prevRevenue > 0
            ? Math.round(((currentRevenue - prevRevenue) / prevRevenue) * 100 * 10) / 10
            : currentRevenue > 0
            ? 100
            : 0;

        const productInfo = productMap.get(productId);
        const reviewRating = ratingsMap.get(productId);
        const avgRating = reviewRating
          ? Math.round(reviewRating * 10) / 10
          : productInfo?.rating
          ? Math.round(productInfo.rating * 10) / 10
          : 0;

        const stockStatus = productInfo?.outOfStock ? 'Out of Stock' : 'In Stock';

        return {
          productName: current.productName || 'Unknown Product',
          unitsSold: current.unitsSold,
          revenue: Math.round(currentRevenue * 10) / 10,
          growth: `${growth >= 0 ? '+' : ''}${growth}%`,
          avgRating,
          stockStatus,
        };
      });

      return {
        productSales,
      };
    } catch (error) {
      this.logger.error('Error in getVendorProductSales:', error);
      return {
        productSales: [],
      };
    }
  }

  async getVendorCustomerDemand(
    user: any,
    range: string = 'last_90_days'
  ): Promise<VendorCustomerDemandResponseDto> {
    try {
      // Get vendor ID from user object
      const userId = user._id|| user.id;
      const vendorDoc = await this.vendorModel.findOne({ userId }).select('_id');
      if (!vendorDoc || !vendorDoc._id) {
        throw new Error('Vendor not found');
      }
      const vendorId = vendorDoc._id;
      if (!vendorId) {
        throw new Error('Vendor not found');
      }
      const now = new Date();

      // Parse range and calculate date boundaries
      let days = 90; // default
      if (range === 'last_7_days') {
        days = 7;
      } else if (range === 'last_30_days') {
        days = 30;
      } else if (range === 'last_90_days') {
        days = 90;
      }

      const currentPeriodStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - days,
        0,
        0,
        0,
        0
      );
      const currentPeriodEnd = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        23,
        59,
        59,
        999
      );

      // Calculate date range for last 6 months
      const sixMonthsAgo = new Date(now);
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

      // Customer Retention - Last 6 months data
      const monthNames = [
        'Jan',
        'Feb',
        'Mar',
        'Apr',
        'May',
        'Jun',
        'Jul',
        'Aug',
        'Sep',
        'Oct',
        'Nov',
        'Dec',
      ];
      const customerRetention: CustomerRetentionPointDto[] = [];

      for (let i = 5; i >= 0; i--) {
        const targetDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthIndex = targetDate.getMonth();
        const monthYear = targetDate.getFullYear();
        const monthStart = new Date(monthYear, monthIndex, 1, 0, 0, 0, 0);
        const monthEnd = new Date(monthYear, monthIndex + 1, 0, 23, 59, 59, 999);

        // Get all unique customers for this month
        const totalCustomersResult = await this.orderModel.aggregate([
          {
            $match: {
              vendorId,
              createdAt: { $gte: monthStart, $lte: monthEnd },
              orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
            },
          },
          {
            $group: {
              _id: '$userId',
            },
          },
          {
            $count: 'totalCustomers',
          },
        ]);

        const totalCustomers =
          totalCustomersResult.length > 0 ? totalCustomersResult[0].totalCustomers : 0;

        // Get customers who ordered before this month
        const customersBeforeThisMonth = await this.orderModel.aggregate([
          {
            $match: {
              vendorId,
              createdAt: { $lt: monthStart },
              orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
            },
          },
          {
            $group: {
              _id: '$userId',
            },
          },
        ]);

        const previousCustomerIds = new Set(
          customersBeforeThisMonth.map((c: any) => c._id.toString())
        );

        // Get repeat customers (ordered in this month AND before this month)
        const customersThisMonth = await this.orderModel.aggregate([
          {
            $match: {
              vendorId,
              createdAt: { $gte: monthStart, $lte: monthEnd },
              orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
            },
          },
          {
            $group: {
              _id: '$userId',
            },
          },
        ]);

        const customersThisMonthIds = new Set(customersThisMonth.map((c: any) => c._id.toString()));

        // Count how many customers from this month also ordered before this month
        const repeatCustomers = Array.from(customersThisMonthIds).filter((id) =>
          previousCustomerIds.has(id)
        ).length;

        customerRetention.push({
          month: monthNames[monthIndex],
          totalCustomers,
          repeatCustomers,
        });
      }

      // Customer Insights - Calculate for current period
      // Total Customers
      const allCustomersResult = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $group: {
            _id: '$userId',
          },
        },
        {
          $count: 'totalCustomers',
        },
      ]);

      const totalCustomers =
        allCustomersResult.length > 0 ? allCustomersResult[0].totalCustomers : 0;

      // Get all historical customers (before current period)
      const historicalCustomersResult = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $lt: currentPeriodStart },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $group: {
            _id: '$userId',
          },
        },
      ]);

      const historicalCustomerIds = new Set(
        historicalCustomersResult.map((c: any) => c._id.toString())
      );

      // Get repeat customers in current period (ordered before AND in current period)
      const currentPeriodCustomersResult = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $group: {
            _id: '$userId',
          },
        },
      ]);

      const currentPeriodCustomerIds = Array.from(
        new Set(currentPeriodCustomersResult.map((c: any) => c._id.toString()))
      );

      const repeatCustomersCount = currentPeriodCustomerIds.filter((id) =>
        historicalCustomerIds.has(id)
      ).length;

      const newCustomersCount = totalCustomers - repeatCustomersCount;
      const repeatOrderRate =
        totalCustomers > 0 ? Math.round((repeatCustomersCount / totalCustomers) * 100) : 0;
      const newCustomersPercentage =
        totalCustomers > 0 ? Math.round((newCustomersCount / totalCustomers) * 100) : 0;
      const returningCustomersPercentage = repeatOrderRate;

      // Customer Ordering Patterns
      // Peak Order Time - Group by hour for better accuracy
      const peakTimeResult = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $group: {
            _id: { $hour: '$createdAt' },
            orderCount: { $sum: 1 },
          },
        },
        {
          $sort: { orderCount: -1 },
        },
        {
          $limit: 1,
        },
      ]);

      let peakOrderTime = '';
      if (peakTimeResult.length > 0 && peakTimeResult[0].orderCount > 0) {
        const hour = peakTimeResult[0]._id;
        // Get average minute for this hour to get more precise time
        const minuteResult = await this.orderModel.aggregate([
          {
            $match: {
              vendorId,
              createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
              orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
            },
          },
          {
            $project: {
              hour: { $hour: '$createdAt' },
              minute: { $minute: '$createdAt' },
            },
          },
          {
            $match: {
              hour: hour,
            },
          },
          {
            $group: {
              _id: null,
              avgMinute: { $avg: '$minute' },
            },
          },
        ]);

        const minute =
          minuteResult.length > 0
            ? Math.round(minuteResult[0].avgMinute / 10) * 10 // Round to nearest 10 minutes
            : 0;
        peakOrderTime = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
      } else {
        // If no data in current period, calculate from all vendor orders
        const allTimePeakResult = await this.orderModel.aggregate([
          {
            $match: {
              vendorId,
              orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
            },
          },
          {
            $group: {
              _id: { $hour: '$createdAt' },
              orderCount: { $sum: 1 },
            },
          },
          {
            $sort: { orderCount: -1 },
          },
          {
            $limit: 1,
          },
        ]);

        if (allTimePeakResult.length > 0 && allTimePeakResult[0].orderCount > 0) {
          const hour = allTimePeakResult[0]._id;
          const minuteResult = await this.orderModel.aggregate([
            {
              $match: {
                vendorId,
                orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
              },
            },
            {
              $project: {
                hour: { $hour: '$createdAt' },
                minute: { $minute: '$createdAt' },
              },
            },
            {
              $match: {
                hour: hour,
              },
            },
            {
              $group: {
                _id: null,
                avgMinute: { $avg: '$minute' },
              },
            },
          ]);

          const minute =
            minuteResult.length > 0 ? Math.round(minuteResult[0].avgMinute / 10) * 10 : 0;
          peakOrderTime = `${hour.toString().padStart(2, '0')}:${minute
            .toString()
            .padStart(2, '0')}`;
        }
      }

      // Busiest Day
      const dayNames = [
        'Sunday',
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
        'Friday',
        'Saturday',
      ];
      const busiestDayResult = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $group: {
            _id: { $dayOfWeek: '$createdAt' },
            orderCount: { $sum: 1 },
          },
        },
        {
          $sort: { orderCount: -1 },
        },
        {
          $limit: 1,
        },
      ]);

      let busiestDay = '';
      if (busiestDayResult.length > 0 && busiestDayResult[0].orderCount > 0) {
        const dayOfWeek = busiestDayResult[0]._id; // MongoDB returns 1-7 (Sunday=1)
        busiestDay = dayNames[dayOfWeek - 1];
      } else {
        // If no data in current period, calculate from all vendor orders
        const allTimeBusiestDayResult = await this.orderModel.aggregate([
          {
            $match: {
              vendorId,
              orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
            },
          },
          {
            $group: {
              _id: { $dayOfWeek: '$createdAt' },
              orderCount: { $sum: 1 },
            },
          },
          {
            $sort: { orderCount: -1 },
          },
          {
            $limit: 1,
          },
        ]);

        if (allTimeBusiestDayResult.length > 0 && allTimeBusiestDayResult[0].orderCount > 0) {
          const dayOfWeek = allTimeBusiestDayResult[0]._id;
          busiestDay = dayNames[dayOfWeek - 1];
        }
      }

      // Avg. Orders/Customer
      const totalOrdersCount = await this.orderModel.countDocuments({
        vendorId,
        createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
        orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
      });

      const avgOrdersPerCustomer =
        totalCustomers > 0 ? Math.round((totalOrdersCount / totalCustomers) * 10) / 10 : 0;

      return {
        customerRetention,
        customerInsights: {
          totalCustomers,
          repeatOrderRate,
          newCustomersPercentage,
          returningCustomersPercentage,
        },
        orderingPatterns: {
          peakOrderTime,
          busiestDay,
          avgOrdersPerCustomer,
        },
      };
    } catch (error) {
      this.logger.error('Error in getVendorCustomerDemand:', error);
      return {
        customerRetention: [],
        customerInsights: {
          totalCustomers: 0,
          repeatOrderRate: 0,
          newCustomersPercentage: 0,
          returningCustomersPercentage: 0,
        },
        orderingPatterns: {
          peakOrderTime: '',
          busiestDay: '',
          avgOrdersPerCustomer: 0,
        },
      };
    }
  }

  async getVendorSalesBreakdown(
    user: any,
    range: string = 'last_90_days'
  ): Promise<VendorSalesBreakdownResponseDto> {
    try {
      // Get vendor ID from user object
      const userId = user._id|| user.id;
      const vendorDoc = await this.vendorModel.findOne({ userId }).select('_id');
      if (!vendorDoc || !vendorDoc._id) {
        throw new Error('Vendor not found');
      }
      const vendorId = vendorDoc._id;
      if (!vendorId) {
        throw new Error('Vendor not found');
      }
      const now = new Date();

      // Parse range and calculate date boundaries
      let days = 90; // default
      if (range === 'last_7_days') {
        days = 7;
      } else if (range === 'last_30_days') {
        days = 30;
      } else if (range === 'last_90_days') {
        days = 90;
      }

      const currentPeriodStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - days,
        0,
        0,
        0,
        0
      );
      const currentPeriodEnd = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        23,
        59,
        59,
        999
      );

      // Get revenue by category
      const categoryRevenueData = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
            orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          },
        },
        {
          $unwind: '$items',
        },
        {
          $match: {
            'items.categoryId': { $exists: true, $ne: null },
          },
        },
        {
          $lookup: {
            from: 'categories',
            localField: 'items.categoryId',
            foreignField: '_id',
            as: 'category',
          },
        },
        {
          $unwind: {
            path: '$category',
            preserveNullAndEmptyArrays: false,
          },
        },
        {
          $group: {
            _id: '$items.categoryId',
            categoryName: { $first: '$category.title' },
            revenue: { $sum: '$items.finalPriceCents' },
          },
        },
        {
          $sort: { revenue: -1 },
        },
      ]);

      // Calculate total revenue
      const totalRevenue = categoryRevenueData.reduce((sum, cat) => sum + cat.revenue, 0);

      // Helper function to generate colors dynamically using HSL color space
      const generateColor = (index: number, total: number): string => {
        // Use HSL color space for even color distribution
        // Hue ranges from 0-360, evenly distributed based on total categories
        const hue = total > 0 ? Math.round((index * 360) / total) : 0;

        // Map hue to color name ranges dynamically
        // This creates a color wheel distribution
        const normalizedHue = hue % 360;

        if (normalizedHue < 15 || normalizedHue >= 345) return 'red';
        if (normalizedHue >= 15 && normalizedHue < 45) return 'orange';
        if (normalizedHue >= 45 && normalizedHue < 75) return 'yellow';
        if (normalizedHue >= 75 && normalizedHue < 150) return 'green';
        if (normalizedHue >= 150 && normalizedHue < 195) return 'cyan';
        if (normalizedHue >= 195 && normalizedHue < 255) return 'blue';
        if (normalizedHue >= 255 && normalizedHue < 285) return 'indigo';
        if (normalizedHue >= 285 && normalizedHue < 315) return 'purple';
        if (normalizedHue >= 315 && normalizedHue < 345) return 'pink';

        return 'red'; // Default fallback
      };

      // Build category revenue data with percentages
      const categoryRevenue: CategoryRevenueDto[] = categoryRevenueData.map(
        (cat: any, index: number) => {
          const revenueInUnits = cat.revenue / 100; // Convert from cents to currency units
          const percentage = totalRevenue > 0 ? Math.round((cat.revenue / totalRevenue) * 100) : 0;

          return {
            categoryName: cat.categoryName || 'Unknown Category',
            percentage,
            revenue: Math.round(revenueInUnits * 10) / 10,
            color: generateColor(index, categoryRevenueData.length),
          };
        }
      );

      return {
        revenueAnalysis: categoryRevenue,
        categoryPerformance: categoryRevenue,
      };
    } catch (error) {
      this.logger.error('Error in getVendorSalesBreakdown:', error);
      return {
        revenueAnalysis: [],
        categoryPerformance: [],
      };
    }
  }

  async getVendorPerformance(
    user: any,
    range: string = 'last_90_days'
  ): Promise<VendorPerformanceResponseDto> {
    try {
      // Get vendor ID from user object
      const userId = user._id|| user.id;
      const vendorDoc = await this.vendorModel.findOne({ userId }).select('_id');
      if (!vendorDoc || !vendorDoc._id) {
        throw new Error('Vendor not found');
      }
      const vendorId = vendorDoc._id;
      if (!vendorId) {
        throw new Error('Vendor not found');
      }
      const now = new Date();

      // Parse range and calculate date boundaries
      let days = 90; // default
      if (range === 'last_7_days') {
        days = 7;
      } else if (range === 'last_30_days') {
        days = 30;
      } else if (range === 'last_90_days') {
        days = 90;
      }

      const currentPeriodStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - days,
        0,
        0,
        0,
        0
      );
      const currentPeriodEnd = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        23,
        59,
        59,
        999
      );

      // Order Fulfillment Rate - percentage of orders that reached DELIVERED or COMPLETED status
      const totalOrdersInPeriod = await this.orderModel.countDocuments({
        vendorId,
        createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
      });

      const fulfilledOrdersCount = await this.orderModel.countDocuments({
        vendorId,
        createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
        orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
      });

      const orderFulfillmentRate =
        totalOrdersInPeriod > 0
          ? Math.round((fulfilledOrdersCount / totalOrdersInPeriod) * 100 * 10) / 10
          : 0;

      // Average Preparation Time - time from confirmedAt to fulfilledAt (or shippedAt if fulfilledAt not available)
      const preparationTimeResult = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
            confirmedAt: { $exists: true, $ne: null },
            $or: [
              { fulfilledAt: { $exists: true, $ne: null } },
              { shippedAt: { $exists: true, $ne: null } },
            ],
          },
        },
        {
          $project: {
            preparationTimeMinutes: {
              $divide: [
                {
                  $subtract: [{ $ifNull: ['$fulfilledAt', '$shippedAt'] }, '$confirmedAt'],
                },
                1000 * 60, // Convert milliseconds to minutes
              ],
            },
          },
        },
        {
          $match: {
            preparationTimeMinutes: { $gt: 0 }, // Only include valid time differences
          },
        },
        {
          $group: {
            _id: null,
            avgPreparationTime: { $avg: '$preparationTimeMinutes' },
          },
        },
      ]);

      const avgPreparationTime =
        preparationTimeResult.length > 0
          ? Math.round((preparationTimeResult[0].avgPreparationTime || 0) * 10) / 10
          : 0;

      // Customer Satisfaction - average rating from reviews for orders in the period
      const satisfactionResult = await this.reviewModel.aggregate([
        {
          $lookup: {
            from: 'orders',
            localField: 'orderId',
            foreignField: '_id',
            as: 'order',
          },
        },
        {
          $unwind: '$order',
        },
        {
          $match: {
            'order.vendorId': vendorId,
            'order.createdAt': { $gte: currentPeriodStart, $lte: currentPeriodEnd },
            rating: { $exists: true, $ne: null },
          },
        },
        {
          $group: {
            _id: null,
            averageRating: { $avg: '$rating' },
          },
        },
      ]);

      const customerSatisfaction =
        satisfactionResult.length > 0
          ? Math.round((satisfactionResult[0].averageRating || 0) * 10) / 10
          : 0;

      // On-Time Delivery Rate - calculate average delivery time first, then see how many orders were delivered within that timeframe
      // Get all delivered orders with delivery times
      const deliveryTimeData = await this.orderModel.aggregate([
        {
          $match: {
            vendorId,
            createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
            orderStatus: OrderStatus.DELIVERED,
            deliveredAt: { $exists: true, $ne: null },
            confirmedAt: { $exists: true, $ne: null },
          },
        },
        {
          $project: {
            deliveryTimeMinutes: {
              $divide: [{ $subtract: ['$deliveredAt', '$confirmedAt'] }, 1000 * 60],
            },
          },
        },
        {
          $match: {
            deliveryTimeMinutes: { $gt: 0 },
          },
        },
        {
          $group: {
            _id: null,
            avgDeliveryTime: { $avg: '$deliveryTimeMinutes' },
          },
        },
      ]);

      let onTimeDeliveryRate = 0;
      if (deliveryTimeData.length > 0 && deliveryTimeData[0].avgDeliveryTime) {
        const avgDeliveryTime = deliveryTimeData[0].avgDeliveryTime;
        // Consider orders delivered within 120% of average delivery time as "on-time"
        const onTimeThreshold = avgDeliveryTime * 1.2;

        const onTimeOrdersResult = await this.orderModel.aggregate([
          {
            $match: {
              vendorId,
              createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
              orderStatus: OrderStatus.DELIVERED,
              deliveredAt: { $exists: true, $ne: null },
              confirmedAt: { $exists: true, $ne: null },
            },
          },
          {
            $project: {
              deliveryTimeMinutes: {
                $divide: [{ $subtract: ['$deliveredAt', '$confirmedAt'] }, 1000 * 60],
              },
            },
          },
          {
            $match: {
              deliveryTimeMinutes: { $gt: 0, $lte: onTimeThreshold },
            },
          },
          {
            $count: 'onTimeOrders',
          },
        ]);

        const onTimeOrders = onTimeOrdersResult.length > 0 ? onTimeOrdersResult[0].onTimeOrders : 0;
        const totalDeliveredOrders = await this.orderModel.countDocuments({
          vendorId,
          createdAt: { $gte: currentPeriodStart, $lte: currentPeriodEnd },
          orderStatus: OrderStatus.DELIVERED,
          deliveredAt: { $exists: true, $ne: null },
        });

        onTimeDeliveryRate =
          totalDeliveredOrders > 0
            ? Math.round((onTimeOrders / totalDeliveredOrders) * 100 * 10) / 10
            : 0;
      }

      // Performance Trends - daily order fulfillment rate for the selected period
      const performanceTrends: PerformanceTrendPointDto[] = [];
      for (let i = days - 1; i >= 0; i--) {
        const date = new Date(now);
        date.setDate(date.getDate() - i);
        const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
        const dayEnd = new Date(
          date.getFullYear(),
          date.getMonth(),
          date.getDate(),
          23,
          59,
          59,
          999
        );

        const dayOrdersResult = await this.orderModel.aggregate([
          {
            $match: {
              vendorId,
              createdAt: { $gte: dayStart, $lte: dayEnd },
            },
          },
          {
            $facet: {
              totalOrders: [{ $count: 'count' }],
              fulfilledOrders: [
                {
                  $match: {
                    orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
                  },
                },
                { $count: 'count' },
              ],
            },
          },
        ]);

        const totalDayOrders =
          dayOrdersResult.length > 0 && dayOrdersResult[0].totalOrders.length > 0
            ? dayOrdersResult[0].totalOrders[0].count
            : 0;
        const fulfilledDayOrders =
          dayOrdersResult.length > 0 && dayOrdersResult[0].fulfilledOrders.length > 0
            ? dayOrdersResult[0].fulfilledOrders[0].count
            : 0;

        // Calculate fulfillment rate for the day
        const dayFulfillmentRate =
          totalDayOrders > 0 ? Math.round((fulfilledDayOrders / totalDayOrders) * 100) : 0;

        performanceTrends.push({
          date: date.toISOString().split('T')[0],
          value: dayFulfillmentRate,
        });
      }

      return {
        orderFulfillmentRate: {
          value: orderFulfillmentRate,
          unit: '%',
        },
        avgPreparationTime: {
          value: avgPreparationTime,
          unit: 'min',
        },
        customerSatisfaction: {
          value: customerSatisfaction,
          unit: 'rating',
        },
        onTimeDelivery: {
          value: onTimeDeliveryRate,
          unit: '%',
        },
        performanceTrends,
      };
    } catch (error) {
      this.logger.error('Error in getVendorPerformance:', error);
      return {
        orderFulfillmentRate: {
          value: 0,
          unit: '%',
        },
        avgPreparationTime: {
          value: 0,
          unit: 'min',
        },
        customerSatisfaction: {
          value: 0,
          unit: 'rating',
        },
        onTimeDelivery: {
          value: 0,
          unit: '%',
        },
        performanceTrends: [],
      };
    }
  }

  async getVendorFinancialStats(): Promise<VendorFinancialStatsResponseDto> {
    try {
      const now = new Date();

      // Calculate current month start and end
      const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const currentMonthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

      // Calculate previous month start and end
      const previousMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const previousMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

      // Get all vendors
      const vendors = await this.vendorModel.find({ status: VendorStatus.ACTIVE }).lean().exec();

      const vendorStats: VendorFinancialStatsDto[] = [];

      // Process each vendor
      for (const vendor of vendors) {
        const vendorId = vendor._id;

        // Calculate current period stats (current month)
        const currentStats = await this.orderModel.aggregate([
          {
            $match: {
              vendorId,
              createdAt: { $gte: currentMonthStart, $lte: currentMonthEnd },
              orderStatus: {
                $in: [
                  OrderStatus.CREATED,
                  OrderStatus.CONFIRMED,
                  OrderStatus.DELIVERED,
                  OrderStatus.COMPLETED,
                  OrderStatus.PACKING,
                  OrderStatus.PICKING,
                  OrderStatus.SHIPPING,
                  OrderStatus.DELIVERING,
                ],
              },
              'totals.totalPayableCents': { $gt: 0 },
            },
          },
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: '$totals.totalPayableCents' },
              totalPlatformFees: { $sum: { $ifNull: ['$platformCommissionCents', 0] } },
              totalPaymentProcessing: { $sum: { $ifNull: ['$paymentProcessingFeeCents', 0] } },
              totalServiceFees: { $sum: { $ifNull: ['$serviceFeeCents', 0] } },
              totalMarketingFees: { $sum: { $ifNull: ['$marketingFeeCents', 0] } },
            },
          },
        ]);

        // Calculate previous period stats (previous month)
        const previousStats = await this.orderModel.aggregate([
          {
            $match: {
              vendorId,
              createdAt: { $gte: previousMonthStart, $lte: previousMonthEnd },
              orderStatus: {
                $in: [
                  OrderStatus.CREATED,
                  OrderStatus.CONFIRMED,
                  OrderStatus.DELIVERED,
                  OrderStatus.COMPLETED,
                  OrderStatus.PACKING,
                  OrderStatus.PICKING,
                  OrderStatus.SHIPPING,
                  OrderStatus.DELIVERING,
                ],
              },
              'totals.totalPayableCents': { $gt: 0 },
            },
          },
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: '$totals.totalPayableCents' },
              totalPlatformFees: { $sum: { $ifNull: ['$platformCommissionCents', 0] } },
              totalPaymentProcessing: { $sum: { $ifNull: ['$paymentProcessingFeeCents', 0] } },
              totalServiceFees: { $sum: { $ifNull: ['$serviceFeeCents', 0] } },
              totalMarketingFees: { $sum: { $ifNull: ['$marketingFeeCents', 0] } },
            },
          },
        ]);

        const current = currentStats[0] || {
          totalRevenue: 0,
          totalPlatformFees: 0,
          totalPaymentProcessing: 0,
          totalServiceFees: 0,
          totalMarketingFees: 0,
        };

        const previous = previousStats[0] || {
          totalRevenue: 0,
          totalPlatformFees: 0,
          totalPaymentProcessing: 0,
          totalServiceFees: 0,
          totalMarketingFees: 0,
        };

        // Convert from cents to KWD
        const currentRevenue = (current.totalRevenue || 0) / 100;
        const previousRevenue = (previous.totalRevenue || 0) / 100;
        const currentPlatformFees = (current.totalPlatformFees || 0) / 100;
        const previousPlatformFees = (previous.totalPlatformFees || 0) / 100;
        const currentTotalFees =
          (current.totalPlatformFees || 0) +
          (current.totalPaymentProcessing || 0) +
          (current.totalServiceFees || 0) +
          (current.totalMarketingFees || 0);
        const currentNetEarnings = (current.totalRevenue - currentTotalFees) / 100;
        const previousNetEarnings =
          ((previous.totalRevenue || 0) -
            ((previous.totalPlatformFees || 0) +
              (previous.totalPaymentProcessing || 0) +
              (previous.totalServiceFees || 0) +
              (previous.totalMarketingFees || 0))) /
          100;

        // Calculate percentage changes
        const revenueChange = this.calculatePercentageChange(currentRevenue, previousRevenue);
        const feesChange = this.calculatePercentageChange(
          currentPlatformFees,
          previousPlatformFees
        );
        const earningsChange = this.calculatePercentageChange(
          currentNetEarnings,
          previousNetEarnings
        );

        // Revenue vs Fees for full year (last 12 months from now)
        const revenueVsFees: RevenueVsFeesPointDto[] = [];
        const monthNames = [
          'January',
          'February',
          'March',
          'April',
          'May',
          'June',
          'July',
          'August',
          'September',
          'October',
          'November',
          'December',
        ];

        // Calculate last 12 months from now
        for (let i = 11; i >= 0; i--) {
          const monthDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const monthStart = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
          const monthEnd = new Date(
            monthDate.getFullYear(),
            monthDate.getMonth() + 1,
            0,
            23,
            59,
            59,
            999
          );

          const monthStats = await this.orderModel.aggregate([
            {
              $match: {
                vendorId,
                createdAt: { $gte: monthStart, $lte: monthEnd },
                orderStatus: {
                  $in: [
                    OrderStatus.CREATED,
                    OrderStatus.CONFIRMED,
                    OrderStatus.DELIVERED,
                    OrderStatus.COMPLETED,
                    OrderStatus.PACKING,
                    OrderStatus.PICKING,
                    OrderStatus.SHIPPING,
                    OrderStatus.DELIVERING,
                  ],
                },
                'totals.totalPayableCents': { $gt: 0 },
              },
            },
            {
              $group: {
                _id: null,
                revenue: { $sum: '$totals.totalPayableCents' },
                fees: {
                  $sum: {
                    $add: [
                      { $ifNull: ['$platformCommissionCents', 0] },
                      { $ifNull: ['$paymentProcessingFeeCents', 0] },
                      { $ifNull: ['$serviceFeeCents', 0] },
                      { $ifNull: ['$marketingFeeCents', 0] },
                    ],
                  },
                },
              },
            },
          ]);

          const monthData = monthStats[0] || { revenue: 0, fees: 0 };
          revenueVsFees.push({
            month: monthNames[monthDate.getMonth()],
            revenue: Math.round(((monthData.revenue || 0) / 100) * 100) / 100,
            fees: Math.round(((monthData.fees || 0) / 100) * 100) / 100,
          });
        }

        // Daily Performance (by day of week)
        const dailyPerformance: DailyPerformancePointDto[] = [];
        const dayNames = [
          'Monday',
          'Tuesday',
          'Wednesday',
          'Thursday',
          'Friday',
          'Saturday',
          'Sunday',
        ];

        // Get orders for last 30 days and group by day of week
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

        for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
          // MongoDB $dayOfWeek (ISO 8601): Monday=1, Tuesday=2, ..., Sunday=7
          // We want: Monday=0, Tuesday=1, ..., Sunday=6
          // So map: 0->Monday(1), 1->Tuesday(2), ..., 6->Sunday(7)
          const mongoDayOfWeek = dayIndex === 6 ? 7 : dayIndex + 1;

          const dayStats = await this.orderModel.aggregate([
            {
              $match: {
                vendorId,
                createdAt: { $gte: thirtyDaysAgo },
                orderStatus: {
                  $in: [
                    OrderStatus.CREATED,
                    OrderStatus.CONFIRMED,
                    OrderStatus.DELIVERED,
                    OrderStatus.COMPLETED,
                    OrderStatus.PACKING,
                    OrderStatus.PICKING,
                    OrderStatus.SHIPPING,
                    OrderStatus.DELIVERING,
                  ],
                },
                'totals.totalPayableCents': { $gt: 0 },
              },
            },
            {
              $addFields: {
                dayOfWeek: { $dayOfWeek: '$createdAt' },
              },
            },
            {
              $match: {
                dayOfWeek: mongoDayOfWeek,
              },
            },
            {
              $group: {
                _id: null,
                totalRevenue: { $sum: '$totals.totalPayableCents' },
                orderCount: { $sum: 1 },
              },
            },
          ]);

          const dayData = dayStats[0] || { totalRevenue: 0, orderCount: 0 };
          // Use revenue as performance metric (could also use order count or average)
          dailyPerformance.push({
            day: dayNames[dayIndex],
            value: Math.round(((dayData.totalRevenue || 0) / 100) * 100) / 100,
          });
        }

        // Available Balance (net earnings - assuming no payouts for now, just use net earnings)
        // In a real system, you'd subtract paid out amounts
        const availableBalance = currentNetEarnings;
        const previousBalance = previousNetEarnings;
        const balanceChange = this.calculatePercentageChange(availableBalance, previousBalance);

        vendorStats.push({
          vendorId: vendorId.toString(),
          vendorName: vendor.title || vendor.arabicTitle || 'Unknown Vendor',
          totalRevenue: {
            value: Math.round(currentRevenue * 100) / 100,
            change: revenueChange,
          },
          platformFees: {
            value: Math.round(currentPlatformFees * 100) / 100,
            change: feesChange,
          },
          netEarnings: {
            value: Math.round(currentNetEarnings * 100) / 100,
            change: earningsChange,
          },
          availableBalance: {
            value: Math.round(availableBalance * 100) / 100,
            change: balanceChange,
            status: availableBalance > 0 ? 'Ready' : 'Pending',
          },
          revenueVsFees,
          dailyPerformance,
        });
      }

      return {
        vendors: vendorStats,
      };
    } catch (error) {
      this.logger.error('Error in getVendorFinancialStats:', error);
      return {
        vendors: [],
      };
    }
  }

  private calculatePercentageChange(current: number, previous: number): string {
    if (previous === 0) {
      return current > 0 ? '+100%' : '+0%';
    }
    const change = ((current - previous) / previous) * 100;
    const roundedChange = Math.round(change * 10) / 10;
    return roundedChange >= 0 ? `+${roundedChange}%` : `${roundedChange}%`;
  }

  async getAdminFinancialDashboard(): Promise<AdminFinancialDashboardResponseDto> {
    try {
      const now = new Date();

      // Calculate current month start and end
      const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const currentMonthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

      // Calculate previous month start and end
      const previousMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const previousMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

      // Calculate Total Revenue (from orders)
      const [currentRevenueStats, previousRevenueStats] = await Promise.all([
        this.orderModel.aggregate([
          {
            $match: {
              createdAt: { $gte: currentMonthStart, $lte: currentMonthEnd },
              orderStatus: {
                $in: [
                  OrderStatus.CREATED,
                  OrderStatus.CONFIRMED,
                  OrderStatus.DELIVERED,
                  OrderStatus.COMPLETED,
                  OrderStatus.PACKING,
                  OrderStatus.PICKING,
                  OrderStatus.SHIPPING,
                  OrderStatus.DELIVERING,
                ],
              },
              'totals.totalPayableCents': { $gt: 0 },
            },
          },
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: '$totals.totalPayableCents' },
              totalPlatformFees: {
                $sum: {
                  $add: [
                    { $ifNull: ['$platformCommissionCents', 0] },
                    { $ifNull: ['$paymentProcessingFeeCents', 0] },
                    { $ifNull: ['$serviceFeeCents', 0] },
                    { $ifNull: ['$marketingFeeCents', 0] },
                  ],
                },
              },
            },
          },
        ]),
        this.orderModel.aggregate([
          {
            $match: {
              createdAt: { $gte: previousMonthStart, $lte: previousMonthEnd },
              orderStatus: {
                $in: [
                  OrderStatus.CREATED,
                  OrderStatus.CONFIRMED,
                  OrderStatus.DELIVERED,
                  OrderStatus.COMPLETED,
                  OrderStatus.PACKING,
                  OrderStatus.PICKING,
                  OrderStatus.SHIPPING,
                  OrderStatus.DELIVERING,
                ],
              },
              'totals.totalPayableCents': { $gt: 0 },
            },
          },
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: '$totals.totalPayableCents' },
              totalPlatformFees: {
                $sum: {
                  $add: [
                    { $ifNull: ['$platformCommissionCents', 0] },
                    { $ifNull: ['$paymentProcessingFeeCents', 0] },
                    { $ifNull: ['$serviceFeeCents', 0] },
                    { $ifNull: ['$marketingFeeCents', 0] },
                  ],
                },
              },
            },
          },
        ]),
      ]);

      const currentRevenue = (currentRevenueStats[0]?.totalRevenue || 0) / 100;
      const previousRevenue = (previousRevenueStats[0]?.totalRevenue || 0) / 100;
      const currentPlatformFees = (currentRevenueStats[0]?.totalPlatformFees || 0) / 100;
      const previousPlatformFees = (previousRevenueStats[0]?.totalPlatformFees || 0) / 100;
      const currentVendorEarnings = currentRevenue - currentPlatformFees;
      const previousVendorEarnings = previousRevenue - previousPlatformFees;

      // Calculate Subscription Revenue (from invoices)
      // For dynamically added subscriptions, match by createdAt or billing_period_start
      const [currentSubscriptionStats, previousSubscriptionStats] = await Promise.all([
        this.invoiceModel.aggregate([
          {
            $match: {
              status: { $in: ['paid', 'partially_refunded'] },
              $or: [
                { paid_at: { $gte: currentMonthStart, $lte: currentMonthEnd } },
                { createdAt: { $gte: currentMonthStart, $lte: currentMonthEnd } },
                { billing_period_start: { $gte: currentMonthStart, $lte: currentMonthEnd } },
              ],
            },
          },
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: '$amount_paid' },
            },
          },
        ]),
        this.invoiceModel.aggregate([
          {
            $match: {
              status: { $in: ['paid', 'partially_refunded'] },
              $or: [
                { paid_at: { $gte: previousMonthStart, $lte: previousMonthEnd } },
                { createdAt: { $gte: previousMonthStart, $lte: previousMonthEnd } },
                { billing_period_start: { $gte: previousMonthStart, $lte: previousMonthEnd } },
              ],
            },
          },
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: '$amount_paid' },
            },
          },
        ]),
      ]);

      const currentSubscriptionRevenue = currentSubscriptionStats[0]?.totalRevenue || 0;
      const previousSubscriptionRevenue = previousSubscriptionStats[0]?.totalRevenue || 0;

      // Revenue by Vendor (top 5 vendors by revenue in current month)
      const revenueByVendorData = await this.orderModel.aggregate([
        {
          $match: {
            createdAt: { $gte: currentMonthStart, $lte: currentMonthEnd },
            orderStatus: {
              $in: [
                OrderStatus.CREATED,
                OrderStatus.CONFIRMED,
                OrderStatus.DELIVERED,
                OrderStatus.COMPLETED,
                OrderStatus.PACKING,
                OrderStatus.PICKING,
                OrderStatus.SHIPPING,
                OrderStatus.DELIVERING,
              ],
            },
            'totals.totalPayableCents': { $gt: 0 },
          },
        },
        {
          $lookup: {
            from: 'vendors',
            localField: 'vendorId',
            foreignField: '_id',
            as: 'vendor',
          },
        },
        {
          $unwind: '$vendor',
        },
        {
          $group: {
            _id: '$vendorId',
            vendorName: { $first: '$vendor.title' },
            revenue: { $sum: '$totals.totalPayableCents' },
          },
        },
        {
          $sort: { revenue: -1 },
        },
        {
          $limit: 5,
        },
      ]);

      const revenueByVendor: RevenueByVendorDto[] = revenueByVendorData.map((vendor) => ({
        vendorName: vendor.vendorName || 'Unknown Vendor',
        revenue: Math.round((vendor.revenue || 0) / 100 * 100) / 100,
      }));

      // Revenue by Subscription Plans
      const revenueByPlanData = await this.invoiceModel.aggregate([
        {
          $match: {
            status: { $in: ['paid', 'partially_refunded'] },
            $or: [
              { paid_at: { $gte: currentMonthStart, $lte: currentMonthEnd } },
              { createdAt: { $gte: currentMonthStart, $lte: currentMonthEnd } },
              { billing_period_start: { $gte: currentMonthStart, $lte: currentMonthEnd } },
            ],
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
            planName: { $first: '$plan.name_en' },
            revenue: { $sum: '$amount_paid' },
          },
        },
      ]);

      const totalSubscriptionRevenue = revenueByPlanData.reduce(
        (sum, plan) => sum + (plan.revenue || 0),
        0
      );

      const revenueBySubscriptionPlans: RevenueBySubscriptionPlanDto[] = revenueByPlanData.map(
        (plan) => ({
          planName: plan.planName || 'Unknown Plan',
          revenue: Math.round((plan.revenue || 0) * 100) / 100,
          percentage:
            totalSubscriptionRevenue > 0
              ? Math.round((plan.revenue / totalSubscriptionRevenue) * 100)
              : 0,
        })
      );

      // Monthly Transaction Breakdown (last 6 months: Revenue and Payouts)
      const monthlyTransactionBreakdown: MonthlyTransactionPointDto[] = [];
      const monthNames = [
        'Jan',
        'Feb',
        'Mar',
        'Apr',
        'May',
        'Jun',
        'Jul',
        'Aug',
        'Sep',
        'Oct',
        'Nov',
        'Dec',
      ];

      for (let i = 5; i >= 0; i--) {
        const monthDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthStart = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
        const monthEnd = new Date(
          monthDate.getFullYear(),
          monthDate.getMonth() + 1,
          0,
          23,
          59,
          59,
          999
        );

        const [monthRevenueData, monthPayoutsData] = await Promise.all([
          this.orderModel.aggregate([
            {
              $match: {
                createdAt: { $gte: monthStart, $lte: monthEnd },
                orderStatus: {
                  $in: [
                    OrderStatus.CREATED,
                    OrderStatus.CONFIRMED,
                    OrderStatus.DELIVERED,
                    OrderStatus.COMPLETED,
                    OrderStatus.PACKING,
                    OrderStatus.PICKING,
                    OrderStatus.SHIPPING,
                    OrderStatus.DELIVERING,
                  ],
                },
                'totals.totalPayableCents': { $gt: 0 },
              },
            },
            {
              $group: {
                _id: null,
                revenue: { $sum: '$totals.totalPayableCents' },
              },
            },
          ]),
          this.orderModel.aggregate([
            {
              $match: {
                createdAt: { $gte: monthStart, $lte: monthEnd },
                orderStatus: {
                  $in: [
                    OrderStatus.CREATED,
                    OrderStatus.CONFIRMED,
                    OrderStatus.DELIVERED,
                    OrderStatus.COMPLETED,
                    OrderStatus.PACKING,
                    OrderStatus.PICKING,
                    OrderStatus.SHIPPING,
                    OrderStatus.DELIVERING,
                  ],
                },
                'totals.totalPayableCents': { $gt: 0 },
              },
            },
            {
              $group: {
                _id: null,
                payouts: {
                  $sum: {
                    $subtract: [
                      '$totals.totalPayableCents',
                      {
                        $add: [
                          { $ifNull: ['$platformCommissionCents', 0] },
                          { $ifNull: ['$paymentProcessingFeeCents', 0] },
                          { $ifNull: ['$serviceFeeCents', 0] },
                          { $ifNull: ['$marketingFeeCents', 0] },
                        ],
                      },
                    ],
                  },
                },
              },
            },
          ]),
        ]);

        const monthRevenue = (monthRevenueData[0]?.revenue || 0) / 100;
        const monthPayouts = (monthPayoutsData[0]?.payouts || 0) / 100;

        monthlyTransactionBreakdown.push({
          month: monthNames[monthDate.getMonth()],
          revenue: Math.round(monthRevenue * 100) / 100,
          payouts: Math.round(monthPayouts * 100) / 100,
        });
      }

      // Payout Status Summary (all time: processed vs pending)
      // Processed payouts = orders that are delivered/completed (vendor earnings)
      // Pending payouts = orders that are in progress but not yet completed
      const [processedPayoutsData, pendingPayoutsData] = await Promise.all([
        this.orderModel.aggregate([
          {
            $match: {
              orderStatus: { $in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
              'totals.totalPayableCents': { $gt: 0 },
            },
          },
          {
            $group: {
              _id: null,
              payouts: {
                $sum: {
                  $subtract: [
                    '$totals.totalPayableCents',
                    {
                      $add: [
                        { $ifNull: ['$platformCommissionCents', 0] },
                        { $ifNull: ['$paymentProcessingFeeCents', 0] },
                        { $ifNull: ['$serviceFeeCents', 0] },
                        { $ifNull: ['$marketingFeeCents', 0] },
                      ],
                    },
                  ],
                },
              },
            },
          },
        ]),
        this.orderModel.aggregate([
          {
            $match: {
              orderStatus: {
                $in: [
                  OrderStatus.CREATED,
                  OrderStatus.CONFIRMED,
                  OrderStatus.PACKING,
                  OrderStatus.PICKING,
                  OrderStatus.SHIPPING,
                  OrderStatus.DELIVERING,
                ],
              },
              'totals.totalPayableCents': { $gt: 0 },
            },
          },
          {
            $group: {
              _id: null,
              payouts: {
                $sum: {
                  $subtract: [
                    '$totals.totalPayableCents',
                    {
                      $add: [
                        { $ifNull: ['$platformCommissionCents', 0] },
                        { $ifNull: ['$paymentProcessingFeeCents', 0] },
                        { $ifNull: ['$serviceFeeCents', 0] },
                        { $ifNull: ['$marketingFeeCents', 0] },
                      ],
                    },
                  ],
                },
              },
            },
          },
        ]),
      ]);

      const payoutStatusSummary: PayoutStatusSummaryDto = {
        processedPayouts: Math.round(((processedPayoutsData[0]?.payouts || 0) / 100) * 100) / 100,
        pendingPayouts: Math.round(((pendingPayoutsData[0]?.payouts || 0) / 100) * 100) / 100,
      };

      // Commission Breakdown (current month)
      const orderCommissions = currentPlatformFees;
      const subscriptionFees = currentSubscriptionRevenue;

      const commissionBreakdown: CommissionBreakdownDto = {
        orderCommissions: Math.round(orderCommissions * 100) / 100,
        subscriptionFees: Math.round(subscriptionFees * 100) / 100,
        totalPlatformRevenue: Math.round((orderCommissions + subscriptionFees) * 100) / 100,
      };

      return {
        totalRevenue: {
          value: Math.round(currentRevenue * 100) / 100,
          change: this.calculatePercentageChange(currentRevenue, previousRevenue),
        },
        platformFees: {
          value: Math.round(currentPlatformFees * 100) / 100,
          change: this.calculatePercentageChange(currentPlatformFees, previousPlatformFees),
        },
        vendorEarnings: {
          value: Math.round(currentVendorEarnings * 100) / 100,
          change: this.calculatePercentageChange(currentVendorEarnings, previousVendorEarnings),
        },
        subscriptionRevenue: {
          value: Math.round(currentSubscriptionRevenue * 100) / 100,
          change: this.calculatePercentageChange(
            currentSubscriptionRevenue,
            previousSubscriptionRevenue
          ),
        },
        revenueByVendor,
        revenueBySubscriptionPlans,
        monthlyTransactionBreakdown,
        payoutStatusSummary,
        commissionBreakdown,
      };
    } catch (error) {
      this.logger.error('Error in getAdminFinancialDashboard:', error);
      return {
        totalRevenue: { value: 0, change: '+0%' },
        platformFees: { value: 0, change: '+0%' },
        vendorEarnings: { value: 0, change: '+0%' },
        subscriptionRevenue: { value: 0, change: '+0%' },
        revenueByVendor: [],
        revenueBySubscriptionPlans: [],
        monthlyTransactionBreakdown: [],
        payoutStatusSummary: { processedPayouts: 0, pendingPayouts: 0 },
        commissionBreakdown: { orderCommissions: 0, subscriptionFees: 0, totalPlatformRevenue: 0 },
      };
    }
  }
}
