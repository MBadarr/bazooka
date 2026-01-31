import { ApiProperty } from '@nestjs/swagger';

export class FinancialMetricDto {
  @ApiProperty({ example: 125420, description: 'Current value in KWD' })
  value!: number;

  @ApiProperty({ example: '+22.1%', description: 'Percentage change from previous period' })
  change!: string;
}

export class RevenueByVendorDto {
  @ApiProperty({ example: 'Al Farooj', description: 'Vendor name' })
  vendorName!: string;

  @ApiProperty({ example: 15800, description: 'Revenue in KWD' })
  revenue!: number;
}

export class RevenueBySubscriptionPlanDto {
  @ApiProperty({ example: 'Premium', description: 'Subscription plan name' })
  planName!: string;

  @ApiProperty({ example: 45, description: 'Percentage of total subscription revenue' })
  percentage!: number;

  @ApiProperty({ example: 13612.5, description: 'Revenue in KWD' })
  revenue!: number;
}

export class MonthlyTransactionPointDto {
  @ApiProperty({ example: 'Jan', description: 'Month abbreviation' })
  month!: string;

  @ApiProperty({ example: 85000, description: 'Revenue in KWD' })
  revenue!: number;

  @ApiProperty({ example: 70000, description: 'Payouts in KWD' })
  payouts!: number;
}

export class PayoutStatusSummaryDto {
  @ApiProperty({ example: 84500, description: 'Processed payouts in KWD' })
  processedPayouts!: number;

  @ApiProperty({ example: 22107, description: 'Pending payouts in KWD' })
  pendingPayouts!: number;
}

export class CommissionBreakdownDto {
  @ApiProperty({ example: 15813, description: 'Order commissions in KWD' })
  orderCommissions!: number;

  @ApiProperty({ example: 3000, description: 'Subscription fees in KWD' })
  subscriptionFees!: number;

  @ApiProperty({ example: 18813, description: 'Total platform revenue in KWD' })
  totalPlatformRevenue!: number;
}

export class AdminFinancialDashboardResponseDto {
  @ApiProperty({ type: FinancialMetricDto, description: 'Total revenue metric' })
  totalRevenue!: FinancialMetricDto;

  @ApiProperty({ type: FinancialMetricDto, description: 'Platform fees metric' })
  platformFees!: FinancialMetricDto;

  @ApiProperty({ type: FinancialMetricDto, description: 'Vendor earnings metric' })
  vendorEarnings!: FinancialMetricDto;

  @ApiProperty({ type: FinancialMetricDto, description: 'Subscription revenue metric' })
  subscriptionRevenue!: FinancialMetricDto;

  @ApiProperty({ type: [RevenueByVendorDto], description: 'Revenue by vendor (top vendors)' })
  revenueByVendor!: RevenueByVendorDto[];

  @ApiProperty({
    type: [RevenueBySubscriptionPlanDto],
    description: 'Revenue by subscription plans',
  })
  revenueBySubscriptionPlans!: RevenueBySubscriptionPlanDto[];

  @ApiProperty({
    type: [MonthlyTransactionPointDto],
    description: 'Monthly transaction breakdown (Revenue and Payouts)',
  })
  monthlyTransactionBreakdown!: MonthlyTransactionPointDto[];

  @ApiProperty({ type: PayoutStatusSummaryDto, description: 'Payout status summary' })
  payoutStatusSummary!: PayoutStatusSummaryDto;

  @ApiProperty({ type: CommissionBreakdownDto, description: 'Commission breakdown' })
  commissionBreakdown!: CommissionBreakdownDto;
}
