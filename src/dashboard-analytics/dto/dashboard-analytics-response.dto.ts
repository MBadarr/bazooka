import { ApiProperty } from '@nestjs/swagger';

export class MetricDto {
  @ApiProperty({ example: 12345, description: 'Current value of the metric' })
  value!: number;

  @ApiProperty({ example: '+12%', description: 'Percentage change from last month' })
  change!: string;

  @ApiProperty({ example: 'from last month', description: 'Change period description' })
  changePeriod!: string;
}

export class RecentActivityDto {
  @ApiProperty({ example: 'New vendor registered', description: 'Activity description' })
  description!: string;

  @ApiProperty({ example: '2 hours ago', description: 'Time since activity occurred' })
  timeAgo!: string;

  @ApiProperty({ example: 'vendor_registration', description: 'Activity type' })
  type!: string;
}

export class DashboardAnalyticsResponseDto {
  @ApiProperty({ type: MetricDto, description: 'Total users metric' })
  totalUsers!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Active vendors metric' })
  activeVendors!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Total orders metric' })
  totalOrders!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Total revenue metric' })
  totalRevenue!: MetricDto;

  @ApiProperty({ type: [RecentActivityDto], description: 'Recent activities in last 24 hours' })
  recentActivities!: RecentActivityDto[];
}

export class PlatformKpiResponseDto {
  @ApiProperty({ type: MetricDto, description: 'Total users count' })
  totalUsers!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Active vendors count' })
  activeVendors!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Total orders count' })
  totalOrders!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Total revenue amount' })
  revenue!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Average order value' })
  averageOrderValue!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Customer retention rate' })
  customerRetention!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Vendor satisfaction rating' })
  vendorSatisfaction!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Order completion rate' })
  orderCompletionRate!: MetricDto;
}

export class SalesTrendPointDto {
  @ApiProperty({ example: 'Jan', description: 'Month label' })
  month!: string;

  @ApiProperty({ example: 85000, description: 'Revenue value in KWD' })
  revenue!: number;

  @ApiProperty({ example: 150, description: 'Number of orders' })
  orders!: number;
}

export class SalesTrendsResponseDto {
  @ApiProperty({ type: [SalesTrendPointDto], description: 'Sales trends data points' })
  data!: SalesTrendPointDto[];

  @ApiProperty({ example: 'Last 30 Days', description: 'Selected time range' })
  timeRange!: string;
}

export class TopCategoryDto {
  @ApiProperty({ example: 'Shawarma', description: 'Category name' })
  categoryName!: string;

  @ApiProperty({ example: 2840, description: 'Number of orders' })
  orderCount!: number;

  @ApiProperty({ example: 'orders this month', description: 'Description' })
  description!: string;
}

export class PeakHourDto {
  @ApiProperty({ example: '7:00 PM - 9:00 PM', description: 'Peak hour time range' })
  timeRange!: string;

  @ApiProperty({ example: 35, description: 'Percentage of daily orders' })
  percentage!: number;

  @ApiProperty({ example: 'of daily orders', description: 'Description' })
  description!: string;
}

export class CustomerSatisfactionDto {
  @ApiProperty({ example: 4.6, description: 'Average rating' })
  averageRating!: number;

  @ApiProperty({ example: 'out of 5 stars', description: 'Description' })
  description!: string;
}

export class AnalyticsCardsResponseDto {
  @ApiProperty({ type: TopCategoryDto, description: 'Top category information' })
  topCategory!: TopCategoryDto;

  @ApiProperty({ type: PeakHourDto, description: 'Peak hour information' })
  peakHour!: PeakHourDto;

  @ApiProperty({ type: CustomerSatisfactionDto, description: 'Customer satisfaction information' })
  customerSatisfaction!: CustomerSatisfactionDto;
}

export class VendorDashboardMetricDto {
  @ApiProperty({ example: 24, description: 'Current metric value' })
  value!: number;

  @ApiProperty({ example: '+12%', description: 'Percentage change' })
  change!: string;

  @ApiProperty({ example: 'Today', description: 'Period description' })
  period!: string;
}

export class MonthlyRevenuePointDto {
  @ApiProperty({ example: 'Jan', description: 'Month abbreviation' })
  month!: string;

  @ApiProperty({ example: 4500, description: 'Revenue in KWD' })
  revenue!: number;
}

export class TopSellingProductDto {
  @ApiProperty({ example: 'Chicken Shawarma', description: 'Product name' })
  productName!: string;

  @ApiProperty({ example: 240, description: 'Sales volume' })
  salesVolume!: number;
}

export class RecentOrderDto {
  @ApiProperty({ example: '#3421', description: 'Order ID' })
  orderId!: string;

  @ApiProperty({ example: 'Ahmad Hassan', description: 'Customer name' })
  customerName!: string;

  @ApiProperty({ example: 3, description: 'Number of items' })
  itemsCount!: number;

  @ApiProperty({ example: 45.5, description: 'Total amount in KWD' })
  total!: number;

  @ApiProperty({ example: 'Processing', description: 'Order status' })
  status!: string;

  @ApiProperty({ example: '2 min ago', description: 'Time ago' })
  timeAgo!: string;
}

export class CustomerInsightDto {
  @ApiProperty({ example: 847, description: 'Repeat customers count' })
  repeatCustomers!: number;

  @ApiProperty({ example: '+23%', description: 'Repeat customers change' })
  repeatCustomersChange!: string;

  @ApiProperty({ example: 45.2, description: 'Average order value in KWD' })
  averageOrderValue!: number;

  @ApiProperty({ example: '+5.2%', description: 'Average order value change' })
  averageOrderValueChange!: string;

  @ApiProperty({ example: 4.8, description: 'Average rating' })
  averageRating!: number;

  @ApiProperty({ example: '+0.2', description: 'Average rating change' })
  averageRatingChange!: string;
}

export class VendorDashboardResponseDto {
  @ApiProperty({ type: VendorDashboardMetricDto, description: 'New orders metric' })
  newOrders!: VendorDashboardMetricDto;

  @ApiProperty({ type: VendorDashboardMetricDto, description: 'Revenue metric' })
  revenue!: VendorDashboardMetricDto;

  @ApiProperty({ type: VendorDashboardMetricDto, description: 'Active products metric' })
  activeProducts!: VendorDashboardMetricDto;

  @ApiProperty({ type: [MonthlyRevenuePointDto], description: 'Monthly revenue data' })
  monthlyRevenue!: MonthlyRevenuePointDto[];

  @ApiProperty({ type: [TopSellingProductDto], description: 'Top selling products' })
  topSellingProducts!: TopSellingProductDto[];

  @ApiProperty({ type: [RecentOrderDto], description: 'Recent orders' })
  recentOrders!: RecentOrderDto[];

  @ApiProperty({ type: CustomerInsightDto, description: 'Customer insights' })
  customerInsights!: CustomerInsightDto;
}

export class DailyActiveUsersDto {
  @ApiProperty({ example: 2850, description: 'Number of daily active users' })
  value!: number;

  @ApiProperty({ example: '+8%', description: 'Percentage change from yesterday' })
  change!: string;

  @ApiProperty({ example: 'from yesterday', description: 'Change period description' })
  changePeriod!: string;
}

export class SessionDurationDto {
  @ApiProperty({ example: 12.5, description: 'Average session duration in minutes' })
  value!: number;

  @ApiProperty({ example: '+5%', description: 'Percentage change this week' })
  change!: string;

  @ApiProperty({ example: 'this week', description: 'Change period description' })
  changePeriod!: string;
}

export class ReturnRateDto {
  @ApiProperty({ example: 73.2, description: 'Return rate percentage' })
  value!: number;

  @ApiProperty({ example: '+3%', description: 'Percentage change this month' })
  change!: string;

  @ApiProperty({ example: 'this month', description: 'Change period description' })
  changePeriod!: string;
}

export class AppRatingDto {
  @ApiProperty({ example: 4.7, description: 'Average app rating' })
  value!: number;

  @ApiProperty({ example: '+0.1', description: 'Change this month' })
  change!: string;

  @ApiProperty({ example: 'this month', description: 'Change period description' })
  changePeriod!: string;
}

export class WeeklyEngagementPointDto {
  @ApiProperty({ example: 'Monday', description: 'Day of the week' })
  day!: string;

  @ApiProperty({ example: 65, description: 'Engagement rate percentage' })
  engagementRate!: number;

  @ApiProperty({ example: 1500, description: 'Number of active users' })
  activeUsers!: number;
}

export class LoyaltyEngagementDto {
  @ApiProperty({ example: 2227, description: 'Number of active members' })
  activeMembers!: number;

  @ApiProperty({ example: 158420, description: 'Total points redeemed' })
  pointsRedeemed!: number;

  @ApiProperty({ example: 1847, description: 'Average points per user' })
  averagePointsPerUser!: number;

  @ApiProperty({ example: 68, description: 'Redemption rate percentage' })
  redemptionRate!: number;
}

export class CustomerEngagementResponseDto {
  @ApiProperty({ type: DailyActiveUsersDto, description: 'Daily active users metric' })
  dailyActiveUsers!: DailyActiveUsersDto;

  @ApiProperty({ type: SessionDurationDto, description: 'Session duration metric' })
  sessionDuration!: SessionDurationDto;

  @ApiProperty({ type: ReturnRateDto, description: 'Return rate metric' })
  returnRate!: ReturnRateDto;

  @ApiProperty({ type: AppRatingDto, description: 'App rating metric' })
  appRating!: AppRatingDto;

  @ApiProperty({ type: [WeeklyEngagementPointDto], description: 'Weekly engagement trends data' })
  weeklyEngagementTrends!: WeeklyEngagementPointDto[];

  @ApiProperty({ type: LoyaltyEngagementDto, description: 'Loyalty program engagement data' })
  loyaltyProgramEngagement!: LoyaltyEngagementDto;
}

export class CategoryDistributionDto {
  @ApiProperty({ example: 'Shawarma', description: 'Category name' })
  categoryName!: string;

  @ApiProperty({ example: 35, description: 'Percentage of total orders' })
  percentage!: number;

  @ApiProperty({ example: 2840, description: 'Number of orders' })
  orderCount!: number;
}

export class TopProductDto {
  @ApiProperty({ example: 'Grilled Chicken Shawarma', description: 'Product name' })
  productName!: string;

  @ApiProperty({ example: 1250, description: 'Number of orders' })
  orderCount!: number;

  @ApiProperty({ example: '+25.3%', description: 'Percentage change' })
  change!: string;
}

export class CategoryPerformanceDto {
  @ApiProperty({ example: 'Shawarma', description: 'Category name' })
  categoryName!: string;

  @ApiProperty({ example: 2840, description: 'Number of orders' })
  orderCount!: number;

  @ApiProperty({ example: 35, description: 'Percentage of total orders' })
  percentage!: number;
}

export class ProductAnalyticsResponseDto {
  @ApiProperty({ type: [CategoryDistributionDto], description: 'Category distribution data' })
  categoryDistribution!: CategoryDistributionDto[];

  @ApiProperty({ type: [CategoryPerformanceDto], description: 'Category performance data' })
  categoryPerformance!: CategoryPerformanceDto[];

  @ApiProperty({ type: [TopProductDto], description: 'Top performing products' })
  topPerformingProducts!: TopProductDto[];
}

export class VendorRevenueDto {
  @ApiProperty({ example: 'Al Farooj', description: 'Vendor name' })
  vendorName!: string;

  @ApiProperty({ example: 15750, description: 'Total revenue in KWD' })
  revenue!: number;
}

export class TopPerformingVendorDto {
  @ApiProperty({ example: 1, description: 'Ranking position' })
  rank!: number;

  @ApiProperty({ example: 'Al Farooj Restaurant', description: 'Vendor name' })
  vendorName!: string;

  @ApiProperty({ example: 15750, description: 'Revenue in KWD' })
  revenue!: number;

  @ApiProperty({ example: '+18.5%', description: 'Percentage change' })
  change!: string;
}

export class VendorAnalyticsResponseDto {
  @ApiProperty({ type: [VendorRevenueDto], description: 'Vendor revenue comparison data' })
  vendorRevenueComparison!: VendorRevenueDto[];

  @ApiProperty({ type: [TopPerformingVendorDto], description: 'Top performing vendors' })
  topPerformingVendors!: TopPerformingVendorDto[];
}

export class CombinedAnalyticsResponseDto {
  @ApiProperty({ type: MetricDto, description: 'Total users count' })
  totalUsers!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Active vendors count' })
  activeVendors!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Total orders count' })
  totalOrders!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Total revenue amount' })
  revenue!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Average order value' })
  averageOrderValue!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Customer retention rate' })
  customerRetention!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Vendor satisfaction rating' })
  vendorSatisfaction!: MetricDto;

  @ApiProperty({ type: MetricDto, description: 'Order completion rate' })
  orderCompletionRate!: MetricDto;

  @ApiProperty({ type: [SalesTrendPointDto], description: 'Sales trends data points' })
  salesTrends!: SalesTrendPointDto[];

  @ApiProperty({ type: TopCategoryDto, description: 'Top category information' })
  topCategory!: TopCategoryDto;

  @ApiProperty({ type: PeakHourDto, description: 'Peak hour information' })
  peakHour!: PeakHourDto;

  @ApiProperty({ type: CustomerSatisfactionDto, description: 'Customer satisfaction information' })
  customerSatisfaction!: CustomerSatisfactionDto;
}
