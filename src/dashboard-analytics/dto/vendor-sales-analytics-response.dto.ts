import { ApiProperty } from '@nestjs/swagger';

export class SalesMetricDto {
  @ApiProperty({ example: 28750.5, description: 'Metric value' })
  value!: number;

  @ApiProperty({ example: '+15.2%', description: 'Percentage change vs previous period' })
  change!: string;
}

export class PerformanceMetricDto {
  @ApiProperty({ example: 98.5, description: 'Metric value (percentage or time)' })
  value!: number;

  @ApiProperty({ example: '%', description: 'Unit (%, min, rating)', required: false })
  unit?: string;
}

export class PerformanceTrendPointDto {
  @ApiProperty({ example: '2024-01-15', description: 'Date' })
  date!: string;

  @ApiProperty({ example: 45, description: 'Value for that date' })
  value!: number;
}

export class RealTimeSalesPointDto {
  @ApiProperty({ example: '2024-01-15', description: 'Date' })
  date!: string;

  @ApiProperty({ example: 4500.5, description: 'Sales revenue for that date' })
  sales!: number;
}

export class TopProductDto {
  @ApiProperty({ example: 'Chicken Shawarma', description: 'Product name' })
  productName!: string;

  @ApiProperty({ example: 245, description: 'Quantity sold' })
  quantitySold!: number;

  @ApiProperty({ example: 6125, description: 'Total revenue generated' })
  revenue!: number;

  @ApiProperty({ example: '+12.5%', description: 'Percentage change vs previous period' })
  change!: string;
}

export class PeakHourPointDto {
  @ApiProperty({ example: '09:00', description: 'Hour in HH:mm format' })
  hour!: string;

  @ApiProperty({ example: 15, description: 'Number of orders at this hour' })
  orderCount!: number;
}

export class VendorSalesAnalyticsResponseDto {
  @ApiProperty({ type: SalesMetricDto, description: 'Total revenue metric' })
  totalRevenue!: SalesMetricDto;

  @ApiProperty({ type: SalesMetricDto, description: 'Total orders metric' })
  totalOrders!: SalesMetricDto;

  @ApiProperty({ type: SalesMetricDto, description: 'Average order size metric' })
  averageOrderSize!: SalesMetricDto;

  @ApiProperty({ type: SalesMetricDto, description: 'Conversion rate metric' })
  conversionRate!: SalesMetricDto;

  @ApiProperty({ type: PerformanceMetricDto, description: 'Order fulfillment rate' })
  orderFulfillmentRate!: PerformanceMetricDto;

  @ApiProperty({ type: PerformanceMetricDto, description: 'Average preparation time' })
  avgPreparationTime!: PerformanceMetricDto;

  @ApiProperty({ type: PerformanceMetricDto, description: 'Customer satisfaction rating' })
  customerSatisfaction!: PerformanceMetricDto;

  @ApiProperty({ type: PerformanceMetricDto, description: 'On-time delivery rate' })
  onTimeDelivery!: PerformanceMetricDto;

  @ApiProperty({ type: [PerformanceTrendPointDto], description: 'Performance trends data' })
  performanceTrends!: PerformanceTrendPointDto[];

  @ApiProperty({ type: [RealTimeSalesPointDto], description: 'Real-time sales data by date' })
  realTimeSales!: RealTimeSalesPointDto[];

  @ApiProperty({ type: [TopProductDto], description: 'Top performing products' })
  topProducts!: TopProductDto[];

  @ApiProperty({ type: [PeakHourPointDto], description: 'Peak hours distribution' })
  peakHours!: PeakHourPointDto[];
}

export class ProductSalesItemDto {
  @ApiProperty({ example: 'Chicken Shawarma', description: 'Product name' })
  productName!: string;

  @ApiProperty({ example: 245, description: 'Number of units sold' })
  unitsSold!: number;

  @ApiProperty({ example: 6125, description: 'Total revenue generated in currency units' })
  revenue!: number;

  @ApiProperty({ example: '+12.5%', description: 'Growth percentage vs previous period' })
  growth!: string;

  @ApiProperty({ example: 4.2, description: 'Average rating of the product' })
  avgRating!: number;

  @ApiProperty({ example: 'In Stock', description: 'Current stock status' })
  stockStatus!: string;
}

export class VendorProductSalesResponseDto {
  @ApiProperty({
    type: [ProductSalesItemDto],
    description: 'List of products with their sales statistics',
  })
  productSales!: ProductSalesItemDto[];
}

export class CustomerRetentionPointDto {
  @ApiProperty({ example: 'Jan', description: 'Month abbreviation' })
  month!: string;

  @ApiProperty({ example: 115, description: 'Total unique customers for the month' })
  totalCustomers!: number;

  @ApiProperty({
    example: 75,
    description:
      'Unique repeat customers for the month (ordered in this month and any previous month)',
  })
  repeatCustomers!: number;
}

export class CustomerInsightsDto {
  @ApiProperty({ example: 2847, description: 'Total number of unique customers' })
  totalCustomers!: number;

  @ApiProperty({ example: 72, description: 'Percentage of repeat order rate' })
  repeatOrderRate!: number;

  @ApiProperty({ example: 28, description: 'Percentage of new customers' })
  newCustomersPercentage!: number;

  @ApiProperty({ example: 72, description: 'Percentage of returning customers' })
  returningCustomersPercentage!: number;
}

export class CustomerOrderingPatternsDto {
  @ApiProperty({ example: '18:30', description: 'Peak order time in HH:mm format' })
  peakOrderTime!: string;

  @ApiProperty({ example: 'Friday', description: 'Busiest day of the week' })
  busiestDay!: string;

  @ApiProperty({ example: 2.3, description: 'Average number of orders per customer' })
  avgOrdersPerCustomer!: number;
}

export class VendorCustomerDemandResponseDto {
  @ApiProperty({
    type: [CustomerRetentionPointDto],
    description: 'Customer retention data over last 6 months',
  })
  customerRetention!: CustomerRetentionPointDto[];

  @ApiProperty({ type: CustomerInsightsDto, description: 'Key customer insights' })
  customerInsights!: CustomerInsightsDto;

  @ApiProperty({ type: CustomerOrderingPatternsDto, description: 'Customer ordering patterns' })
  orderingPatterns!: CustomerOrderingPatternsDto;
}

export class CategoryRevenueDto {
  @ApiProperty({ example: 'Main Courses', description: 'Category name' })
  categoryName!: string;

  @ApiProperty({ example: 45, description: 'Percentage of total revenue' })
  percentage!: number;

  @ApiProperty({ example: 12500, description: 'Revenue in currency units' })
  revenue!: number;

  @ApiProperty({ example: 'orange', description: 'Color identifier for visualization' })
  color!: string;
}

export class VendorSalesBreakdownResponseDto {
  @ApiProperty({ type: [CategoryRevenueDto], description: 'Revenue analysis by category' })
  revenueAnalysis!: CategoryRevenueDto[];

  @ApiProperty({ type: [CategoryRevenueDto], description: 'Category performance details' })
  categoryPerformance!: CategoryRevenueDto[];
}

export class VendorPerformanceResponseDto {
  @ApiProperty({ type: PerformanceMetricDto, description: 'Order fulfillment rate percentage' })
  orderFulfillmentRate!: PerformanceMetricDto;

  @ApiProperty({ type: PerformanceMetricDto, description: 'Average preparation time in minutes' })
  avgPreparationTime!: PerformanceMetricDto;

  @ApiProperty({ type: PerformanceMetricDto, description: 'Customer satisfaction rating' })
  customerSatisfaction!: PerformanceMetricDto;

  @ApiProperty({ type: PerformanceMetricDto, description: 'On-time delivery rate percentage' })
  onTimeDelivery!: PerformanceMetricDto;

  @ApiProperty({ type: [PerformanceTrendPointDto], description: 'Performance trends over time' })
  performanceTrends!: PerformanceTrendPointDto[];
}
