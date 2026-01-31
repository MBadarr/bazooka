import { ApiProperty } from '@nestjs/swagger';

export class FinancialMetricDto {
  @ApiProperty({ example: 15750.0, description: 'Current value in KWD' })
  value!: number;

  @ApiProperty({ example: '+22.1%', description: 'Percentage change' })
  change!: string;

  @ApiProperty({ example: 'Ready', description: 'Status or period description' })
  status?: string;
}

export class RevenueVsFeesPointDto {
  @ApiProperty({ example: 'January', description: 'Month name' })
  month!: string;

  @ApiProperty({ example: 5500, description: 'Revenue in KWD' })
  revenue!: number;

  @ApiProperty({ example: 500, description: 'Fees in KWD' })
  fees!: number;
}

export class DailyPerformancePointDto {
  @ApiProperty({ example: 'Monday', description: 'Day of the week' })
  day!: string;

  @ApiProperty({ example: 450, description: 'Performance value' })
  value!: number;
}

export class VendorFinancialStatsDto {
  @ApiProperty({ example: '507f1f77bcf86cd799439011', description: 'Vendor ID' })
  vendorId!: string;

  @ApiProperty({ example: 'Al Farooj Restaurant', description: 'Vendor name' })
  vendorName!: string;

  @ApiProperty({ type: FinancialMetricDto, description: 'Total revenue metric' })
  totalRevenue!: FinancialMetricDto;

  @ApiProperty({ type: FinancialMetricDto, description: 'Platform fees metric' })
  platformFees!: FinancialMetricDto;

  @ApiProperty({ type: FinancialMetricDto, description: 'Net earnings metric' })
  netEarnings!: FinancialMetricDto;

  @ApiProperty({ type: FinancialMetricDto, description: 'Available balance metric' })
  availableBalance!: FinancialMetricDto;

  @ApiProperty({
    type: [RevenueVsFeesPointDto],
    description: 'Revenue vs Fees data for full year (12 months)',
  })
  revenueVsFees!: RevenueVsFeesPointDto[];

  @ApiProperty({
    type: [DailyPerformancePointDto],
    description: 'Daily performance by day of week',
  })
  dailyPerformance!: DailyPerformancePointDto[];
}

export class VendorFinancialStatsResponseDto {
  @ApiProperty({
    type: [VendorFinancialStatsDto],
    description: 'Financial statistics for each vendor',
  })
  vendors!: VendorFinancialStatsDto[];
}
