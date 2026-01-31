import { Controller, Get, UseGuards, Query, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { DashboardAnalyticsService } from './dashboard-analytics.service';
import {
  DashboardAnalyticsResponseDto,
  CombinedAnalyticsResponseDto,
  VendorAnalyticsResponseDto,
  ProductAnalyticsResponseDto,
  CustomerEngagementResponseDto,
  VendorDashboardResponseDto,
} from './dto/dashboard-analytics-response.dto';
import { VendorFinancialStatsResponseDto } from './dto/vendor-financial-stats-response.dto';
import { AdminFinancialDashboardResponseDto } from './dto/admin-financial-dashboard-response.dto';
import {
  VendorSalesAnalyticsResponseDto,
  VendorProductSalesResponseDto,
  VendorCustomerDemandResponseDto,
  VendorSalesBreakdownResponseDto,
  VendorPerformanceResponseDto,
} from './dto/vendor-sales-analytics-response.dto';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { VendorOrAdminGuard } from '../auth/vendor-or-admin.guard';
import { AdminGuard } from '../auth/admin.guard';
import { AdminOrSubAdminGuard } from '../auth/admin-or-sub-admin.guard';

@ApiTags('Dashboard Analytics')
@Controller('dashboard-analytics')
export class DashboardAnalyticsController {
  constructor(private readonly dashboardAnalyticsService: DashboardAnalyticsService) {}

  @Get()
  @ApiOperation({
    summary: 'Get dashboard analytics',
    description:
      'Retrieve comprehensive dashboard analytics including user metrics, order statistics, revenue data, and recent activities',
  })
  @ApiResponse({
    status: 200,
    description: 'Dashboard analytics retrieved successfully',
    type: DashboardAnalyticsResponseDto,
  })
  @ResponseMessage('Dashboard analytics retrieved successfully')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, VendorOrAdminGuard)
  async getDashboardAnalytics(): Promise<DashboardAnalyticsResponseDto> {
    return this.dashboardAnalyticsService.getDashboardAnalytics();
  }

  @Get('platform-kpi')
  @ApiOperation({
    summary: 'Get platform KPI statistics',
    description:
      'Retrieve platform key performance indicators including total users, active vendors, orders, revenue, average order value, customer retention, vendor satisfaction, order completion rate, sales trends, top category, peak hour, and customer satisfaction. Access restricted to admin only.',
  })
  @ApiResponse({
    status: 200,
    description: 'Platform KPI statistics retrieved successfully',
    type: CombinedAnalyticsResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden: requires admin role',
  })
  @ResponseMessage('Platform KPI statistics retrieved successfully')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  async getPlatformKpiStats(@Query('range') range?: string): Promise<CombinedAnalyticsResponseDto> {
    return this.dashboardAnalyticsService.getCombinedAnalytics(range);
  }

  @Get('vendor-analytics')
  @ApiOperation({
    summary: 'Get vendor analytics statistics',
    description:
      'Retrieve vendor analytics including vendor revenue comparison and top performing vendors. Access restricted to admin only.',
  })
  @ApiResponse({
    status: 200,
    description: 'Vendor analytics retrieved successfully',
    type: VendorAnalyticsResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden: requires admin role',
  })
  @ResponseMessage('Vendor analytics retrieved successfully')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  async getVendorAnalytics(): Promise<VendorAnalyticsResponseDto> {
    return this.dashboardAnalyticsService.getVendorAnalytics();
  }

  @Get('product-analytics')
  @ApiOperation({
    summary: 'Get product analytics statistics',
    description:
      'Retrieve product analytics including category distribution, category performance, and top performing products. Access restricted to admin only.',
  })
  @ApiResponse({
    status: 200,
    description: 'Product analytics retrieved successfully',
    type: ProductAnalyticsResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden: requires admin role',
  })
  @ResponseMessage('Product analytics retrieved successfully')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  async getProductAnalytics(): Promise<ProductAnalyticsResponseDto> {
    return this.dashboardAnalyticsService.getProductAnalytics();
  }

  @Get('customer-engagement')
  @ApiOperation({
    summary: 'Get customer engagement analytics',
    description:
      'Retrieve customer engagement metrics including daily active users, session duration, return rate, app rating, weekly engagement trends, and loyalty program engagement. Access restricted to admin only.',
  })
  @ApiResponse({
    status: 200,
    description: 'Customer engagement analytics retrieved successfully',
    type: CustomerEngagementResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden: requires admin role',
  })
  @ResponseMessage('Customer engagement analytics retrieved successfully')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  async getCustomerEngagement(): Promise<CustomerEngagementResponseDto> {
    return this.dashboardAnalyticsService.getCustomerEngagement();
  }

  @Get('vendor-dashboard')
  @ApiOperation({
    summary: 'Get vendor dashboard statistics',
    description:
      'Retrieve vendor-specific dashboard statistics including new orders, revenue, active products, monthly revenue, top selling products, recent orders, and customer insights. Access restricted to vendors.',
  })
  @ApiResponse({
    status: 200,
    description: 'Vendor dashboard statistics retrieved successfully',
    type: VendorDashboardResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden: vendor access required',
  })
  @ResponseMessage('Vendor dashboard statistics retrieved successfully')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, VendorOrAdminGuard)
  async getVendorDashboard(@Request() req: any): Promise<VendorDashboardResponseDto> {
    return this.dashboardAnalyticsService.getVendorDashboard(req.user);
  }

  @Get('vendor-sales-analytics')
  @ApiOperation({
    summary: 'Get vendor sales analytics',
    description:
      'Retrieve vendor-specific sales analytics including revenue, orders, average order size, conversion rate, fulfillment metrics, and performance trends. Supports date range filters: last_7_days, last_30_days, last_90_days. Access restricted to vendors.',
  })
  @ApiQuery({
    name: 'range',
    required: false,
    enum: ['last_7_days', 'last_30_days', 'last_90_days'],
    description: 'Date range filter for analytics',
    example: 'last_90_days',
  })
  @ApiResponse({
    status: 200,
    description: 'Vendor sales analytics retrieved successfully',
    type: VendorSalesAnalyticsResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden: vendor access required',
  })
  @ResponseMessage('Vendor sales analytics retrieved successfully')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, VendorOrAdminGuard)
  async getVendorSalesAnalytics(
    @Request() req: any,
    @Query('range') range?: string
  ): Promise<VendorSalesAnalyticsResponseDto> {
    const validRange =
      range && ['last_7_days', 'last_30_days', 'last_90_days'].includes(range)
        ? range
        : 'last_90_days';
    return this.dashboardAnalyticsService.getVendorSalesAnalytics(req.user, validRange);
  }

  @Get('vendor-product-sales')
  @ApiOperation({
    summary: 'Get vendor sales by product',
    description:
      'Retrieve vendor-specific sales statistics for each product including units sold, revenue, growth percentage, average rating, and stock status. Supports date range filters: last_7_days, last_30_days, last_90_days. Access restricted to vendors.',
  })
  @ApiQuery({
    name: 'range',
    required: false,
    enum: ['last_7_days', 'last_30_days', 'last_90_days'],
    description: 'Date range filter for product sales data',
    example: 'last_90_days',
  })
  @ApiResponse({
    status: 200,
    description: 'Vendor product sales statistics retrieved successfully',
    type: VendorProductSalesResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden: vendor access required',
  })
  @ResponseMessage('Vendor product sales statistics retrieved successfully')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, VendorOrAdminGuard)
  async getVendorProductSales(
    @Request() req: any,
    @Query('range') range?: string
  ): Promise<VendorProductSalesResponseDto> {
    const validRange =
      range && ['last_7_days', 'last_30_days', 'last_90_days'].includes(range)
        ? range
        : 'last_90_days';
    return this.dashboardAnalyticsService.getVendorProductSales(req.user, validRange);
  }

  @Get('vendor-customer-demand')
  @ApiOperation({
    summary: 'Get vendor customer demand analytics',
    description:
      'Retrieve vendor-specific customer demand analytics including customer retention trends, customer insights, and ordering patterns. Supports date range filters: last_7_days, last_30_days, last_90_days. Access restricted to vendors.',
  })
  @ApiQuery({
    name: 'range',
    required: false,
    enum: ['last_7_days', 'last_30_days', 'last_90_days'],
    description: 'Date range filter for customer demand data',
    example: 'last_90_days',
  })
  @ApiResponse({
    status: 200,
    description: 'Vendor customer demand analytics retrieved successfully',
    type: VendorCustomerDemandResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden: vendor access required',
  })
  @ResponseMessage('Vendor customer demand analytics retrieved successfully')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, VendorOrAdminGuard)
  async getVendorCustomerDemand(
    @Request() req: any,
    @Query('range') range?: string
  ): Promise<VendorCustomerDemandResponseDto> {
    const validRange =
      range && ['last_7_days', 'last_30_days', 'last_90_days'].includes(range)
        ? range
        : 'last_90_days';
    return this.dashboardAnalyticsService.getVendorCustomerDemand(req.user, validRange);
  }

  @Get('vendor-sales-breakdown')
  @ApiOperation({
    summary: 'Get vendor sales breakdown by category',
    description:
      'Retrieve vendor-specific sales breakdown including revenue analysis and category performance. Shows revenue distribution across categories with percentages. Supports date range filters: last_7_days, last_30_days, last_90_days. Access restricted to vendors.',
  })
  @ApiQuery({
    name: 'range',
    required: false,
    enum: ['last_7_days', 'last_30_days', 'last_90_days'],
    description: 'Date range filter for sales breakdown data',
    example: 'last_90_days',
  })
  @ApiResponse({
    status: 200,
    description: 'Vendor sales breakdown retrieved successfully',
    type: VendorSalesBreakdownResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden: vendor access required',
  })
  @ResponseMessage('Vendor sales breakdown retrieved successfully')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, VendorOrAdminGuard)
  async getVendorSalesBreakdown(
    @Request() req: any,
    @Query('range') range?: string
  ): Promise<VendorSalesBreakdownResponseDto> {
    const validRange =
      range && ['last_7_days', 'last_30_days', 'last_90_days'].includes(range)
        ? range
        : 'last_90_days';
    return this.dashboardAnalyticsService.getVendorSalesBreakdown(req.user, validRange);
  }

  @Get('vendor-performance')
  @ApiOperation({
    summary: 'Get vendor performance metrics',
    description:
      'Retrieve vendor-specific performance metrics including order fulfillment rate, average preparation time, customer satisfaction, on-time delivery rate, and performance trends. Supports date range filters: last_7_days, last_30_days, last_90_days. Access restricted to vendors.',
  })
  @ApiQuery({
    name: 'range',
    required: false,
    enum: ['last_7_days', 'last_30_days', 'last_90_days'],
    description: 'Date range filter for performance data',
    example: 'last_90_days',
  })
  @ApiResponse({
    status: 200,
    description: 'Vendor performance metrics retrieved successfully',
    type: VendorPerformanceResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden: vendor access required',
  })
  @ResponseMessage('Vendor performance metrics retrieved successfully')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, VendorOrAdminGuard)
  async getVendorPerformance(
    @Request() req: any,
    @Query('range') range?: string
  ): Promise<VendorPerformanceResponseDto> {
    const validRange =
      range && ['last_7_days', 'last_30_days', 'last_90_days'].includes(range)
        ? range
        : 'last_90_days';
    return this.dashboardAnalyticsService.getVendorPerformance(req.user, validRange);
  }

  @Get('vendor-financial-stats')
  @ApiOperation({
    summary: 'Get financial statistics for each vendor',
    description:
      'Retrieve comprehensive financial statistics for each vendor including total revenue, platform fees, net earnings, available balance, revenue vs fees chart (full year - 12 months), and daily performance metrics. All values are dynamically calculated from orders. Access restricted to admin only.',
  })
  @ApiResponse({
    status: 200,
    description: 'Vendor financial statistics retrieved successfully',
    type: VendorFinancialStatsResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden: requires admin role',
  })
  @ResponseMessage('Vendor financial statistics retrieved successfully')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getVendorFinancialStats(): Promise<VendorFinancialStatsResponseDto> {
    return this.dashboardAnalyticsService.getVendorFinancialStats();
  }

  @Get('admin-financial-dashboard')
  @ApiOperation({
    summary: 'Get admin financial dashboard statistics',
    description:
      'Retrieve comprehensive financial statistics for admin dashboard including total revenue, platform fees, vendor earnings, subscription revenue, revenue by vendor chart, revenue by subscription plans chart, monthly transaction breakdown, payout status summary, and commission breakdown. All values are dynamically calculated from orders and subscriptions. Access restricted to admin only.',
  })
  @ApiResponse({
    status: 200,
    description: 'Admin financial dashboard statistics retrieved successfully',
    type: AdminFinancialDashboardResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden: requires admin role',
  })
  @ResponseMessage('Admin financial dashboard statistics retrieved successfully')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  async getAdminFinancialDashboard(): Promise<AdminFinancialDashboardResponseDto> {
    return this.dashboardAnalyticsService.getAdminFinancialDashboard();
  }
}
