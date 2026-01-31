import { Controller, Get, Query, UseGuards, HttpCode, HttpStatus, Delete } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AdminGuard } from '../../auth/admin.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { SubscriptionAnalyticsService } from '../services/subscription-analytics.service';
import { AnalyticsQueryDto } from '../dto/analytics-query.dto';
import {
  AnalyticsDashboardDto,
  MRRCalculationDto,
  ChurnRateMetricsDto,
  SubscriptionMetricsDto,
  RevenueReportDto,
  SubscriptionCountByPlanDto,
  SubscriptionStatusDistributionDto,
} from '../dto/analytics-response.dto';

@ApiTags('Admin - Subscription Analytics')
@Controller('admin/subscription-analytics')
@UseGuards(JwtAuthGuard, AdminGuard)
@ApiBearerAuth()
export class AdminAnalyticsController {
  constructor(private readonly analyticsService: SubscriptionAnalyticsService) {}

  @Get('dashboard')
  @ApiOperation({
    summary: 'Get comprehensive analytics dashboard',
    description:
      'Returns MRR, churn rate, subscription metrics, and revenue report in one response',
  })
  @ApiResponse({
    status: 200,
    description: 'Analytics dashboard data retrieved successfully',
    type: AnalyticsDashboardDto,
  })
  @ApiQuery({ type: AnalyticsQueryDto })
  @ResponseMessage('Analytics dashboard data retrieved successfully')
  async getDashboard(@Query() query: AnalyticsQueryDto): Promise<AnalyticsDashboardDto> {
    const startDate = query.start_date ? new Date(query.start_date) : undefined;
    const endDate = query.end_date ? new Date(query.end_date) : undefined;
    const useCache = query.use_cache ?? true;

    return this.analyticsService.getAnalyticsDashboard(startDate, endDate, useCache);
  }

  @Get('mrr')
  @ApiOperation({
    summary: 'Get Monthly Recurring Revenue (MRR) calculation',
    description: 'Returns current MRR, previous MRR, and growth metrics',
  })
  @ApiResponse({
    status: 200,
    description: 'MRR calculation retrieved successfully',
    type: MRRCalculationDto,
  })
  @ApiQuery({
    name: 'use_cache',
    required: false,
    type: Boolean,
    description: 'Whether to use cached data',
  })
  @ResponseMessage('MRR calculation retrieved successfully')
  async getMRR(@Query('use_cache') useCache: boolean = true): Promise<MRRCalculationDto> {
    return this.analyticsService.calculateMRR(useCache);
  }

  @Get('churn-rate')
  @ApiOperation({
    summary: 'Get churn rate metrics for a period',
    description: 'Returns churn rate percentage and related metrics for the specified period',
  })
  @ApiResponse({
    status: 200,
    description: 'Churn rate metrics retrieved successfully',
    type: ChurnRateMetricsDto,
  })
  @ApiQuery({ type: AnalyticsQueryDto })
  @ResponseMessage('Churn rate metrics retrieved successfully')
  async getChurnRate(@Query() query: AnalyticsQueryDto): Promise<ChurnRateMetricsDto> {
    const now = new Date();
    const startDate = query.start_date
      ? new Date(query.start_date)
      : new Date(now.getFullYear(), now.getMonth(), 1);
    const endDate = query.end_date ? new Date(query.end_date) : now;
    const useCache = query.use_cache ?? true;

    return this.analyticsService.calculateChurnRate(startDate, endDate, useCache);
  }

  @Get('subscription-metrics')
  @ApiOperation({
    summary: 'Get subscription metrics by status',
    description:
      'Returns count of subscriptions grouped by status (active, trialing, canceled, etc.)',
  })
  @ApiResponse({
    status: 200,
    description: 'Subscription metrics retrieved successfully',
    type: SubscriptionMetricsDto,
  })
  @ApiQuery({
    name: 'use_cache',
    required: false,
    type: Boolean,
    description: 'Whether to use cached data',
  })
  @ResponseMessage('Subscription metrics retrieved successfully')
  async getSubscriptionMetrics(
    @Query('use_cache') useCache: boolean = true
  ): Promise<SubscriptionMetricsDto> {
    return this.analyticsService.getSubscriptionMetrics(useCache);
  }

  @Get('revenue-report')
  @ApiOperation({
    summary: 'Generate revenue report for a date range',
    description: 'Returns detailed revenue breakdown including total, refunds, and revenue by plan',
  })
  @ApiResponse({
    status: 200,
    description: 'Revenue report generated successfully',
    type: RevenueReportDto,
  })
  @ApiQuery({ type: AnalyticsQueryDto })
  @ResponseMessage('Revenue report generated successfully')
  async getRevenueReport(@Query() query: AnalyticsQueryDto): Promise<RevenueReportDto> {
    const now = new Date();
    const startDate = query.start_date
      ? new Date(query.start_date)
      : new Date(now.getFullYear(), now.getMonth(), 1);
    const endDate = query.end_date ? new Date(query.end_date) : now;
    const useCache = query.use_cache ?? true;

    return this.analyticsService.generateRevenueReport(startDate, endDate, useCache);
  }

  @Get('subscription-count-by-plan')
  @ApiOperation({
    summary: 'Get subscription count grouped by plan',
    description: 'Returns the number of active subscriptions for each plan',
  })
  @ApiResponse({
    status: 200,
    description: 'Subscription count by plan retrieved successfully',
    type: [SubscriptionCountByPlanDto],
  })
  @ResponseMessage('Subscription count by plan retrieved successfully')
  async getSubscriptionCountByPlan(): Promise<SubscriptionCountByPlanDto[]> {
    return this.analyticsService.getSubscriptionCountByPlan();
  }

  @Get('subscription-status-distribution')
  @ApiOperation({
    summary: 'Get subscription status distribution',
    description:
      'Returns the distribution of subscriptions across different statuses with percentages',
  })
  @ApiResponse({
    status: 200,
    description: 'Subscription status distribution retrieved successfully',
    type: [SubscriptionStatusDistributionDto],
  })
  @ResponseMessage('Subscription status distribution retrieved successfully')
  async getSubscriptionStatusDistribution(): Promise<SubscriptionStatusDistributionDto[]> {
    return this.analyticsService.getSubscriptionStatusDistribution();
  }

  @Delete('cache')
  @ApiOperation({
    summary: 'Clear analytics cache',
    description: 'Clears all cached analytics data to force fresh calculations',
  })
  @ApiResponse({
    status: 200,
    description: 'Analytics cache cleared successfully',
  })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Analytics cache cleared successfully')
  async clearCache(): Promise<void> {
    return this.analyticsService.clearAnalyticsCache();
  }
}
