import { ApiProperty } from '@nestjs/swagger';

export class PaymentMethodDistributionDto {
  @ApiProperty({ description: 'Number of subscriptions using this payment method' })
  count!: number;

  @ApiProperty({ description: 'Percentage of total subscriptions using this method' })
  percentage!: number;
}

export class EnhancedBillingStatisticsDto {
  @ApiProperty({ description: 'Total number of subscriptions' })
  totalSubscriptions!: number;

  @ApiProperty({ description: 'Number of active subscriptions' })
  activeSubscriptions!: number;

  @ApiProperty({ description: 'Number of past due subscriptions' })
  pastDueSubscriptions!: number;

  @ApiProperty({ description: 'Number of subscriptions using tokenized payments' })
  tokenizedPaymentSubscriptions!: number;

  @ApiProperty({ description: 'Number of subscriptions using recurring payments' })
  recurringPaymentSubscriptions!: number;

  @ApiProperty({ description: 'Number of subscriptions using regular payments' })
  regularPaymentSubscriptions!: number;

  @ApiProperty({ description: 'Number of subscriptions due for billing' })
  subscriptionsDueForBilling!: number;

  @ApiProperty({
    description: 'Distribution of payment methods',
    type: 'object',
    properties: {
      tokenized: { $ref: '#/components/schemas/PaymentMethodDistributionDto' } as any,
      recurring: { $ref: '#/components/schemas/PaymentMethodDistributionDto' } as any,
      regular: { $ref: '#/components/schemas/PaymentMethodDistributionDto' } as any,
    },
  })
  paymentMethodDistribution!: {
    tokenized: PaymentMethodDistributionDto;
    recurring: PaymentMethodDistributionDto;
    regular: PaymentMethodDistributionDto;
  };
}

export class BillingErrorDto {
  @ApiProperty({ description: 'Subscription ID that failed' })
  subscriptionId!: string;

  @ApiProperty({ description: 'Error message' })
  error!: string;

  @ApiProperty({ description: 'Billing strategy that was attempted' })
  billingStrategy!: string;
}

export class EnhancedBillingResultDto {
  @ApiProperty({ description: 'Number of subscriptions processed' })
  processedSubscriptions!: number;

  @ApiProperty({ description: 'Number of successful billings' })
  successfulBillings!: number;

  @ApiProperty({ description: 'Number of failed billings' })
  failedBillings!: number;

  @ApiProperty({ description: 'Number of tokenized payments processed' })
  tokenizedPayments!: number;

  @ApiProperty({ description: 'Number of recurring payments processed' })
  recurringPayments!: number;

  @ApiProperty({ description: 'Number of regular payments processed' })
  regularPayments!: number;

  @ApiProperty({
    description: 'List of billing errors',
    type: [BillingErrorDto],
  })
  errors!: BillingErrorDto[];
}

export class PaymentMethodPerformanceDto {
  @ApiProperty({ description: 'Total number of payments' })
  total!: number;

  @ApiProperty({ description: 'Success rate percentage' })
  successRate!: number;

  @ApiProperty({ description: 'Average processing time in seconds' })
  averageProcessingTime!: number;
}

export class RecurringPaymentPerformanceDto {
  @ApiProperty({ description: 'Total number of recurring payments' })
  total!: number;

  @ApiProperty({ description: 'Success rate percentage' })
  successRate!: number;

  @ApiProperty({ description: 'Number of next scheduled executions' })
  nextExecutions!: number;
}

export class RegularPaymentPerformanceDto {
  @ApiProperty({ description: 'Total number of regular payments' })
  total!: number;

  @ApiProperty({ description: 'Success rate percentage' })
  successRate!: number;

  @ApiProperty({ description: 'Number of pending payments' })
  pendingPayments!: number;
}

export class PaymentMethodPerformanceReportDto {
  @ApiProperty({
    description: 'Tokenized payment performance metrics',
    type: PaymentMethodPerformanceDto,
  })
  tokenizedPayments!: PaymentMethodPerformanceDto;

  @ApiProperty({
    description: 'Recurring payment performance metrics',
    type: RecurringPaymentPerformanceDto,
  })
  recurringPayments!: RecurringPaymentPerformanceDto;

  @ApiProperty({
    description: 'Regular payment performance metrics',
    type: RegularPaymentPerformanceDto,
  })
  regularPayments!: RegularPaymentPerformanceDto;

  @ApiProperty({
    description: 'Performance improvement recommendations',
    type: [String],
  })
  recommendations!: string[];
}

export class BillingJobStatisticsDto {
  @ApiProperty({ description: 'Last enhanced billing run timestamp', required: false })
  lastEnhancedBillingRun?: Date;

  @ApiProperty({ description: 'Last tokenized retry run timestamp', required: false })
  lastTokenizedRetryRun?: Date;

  @ApiProperty({ description: 'Last recurring health check run timestamp', required: false })
  lastRecurringHealthCheckRun?: Date;

  @ApiProperty({
    description: 'Enhanced billing statistics',
    type: 'object',
  } as any)
  enhancedBillingStatistics!: Record<string, unknown>;
}

export class OptimizationRecommendationDto {
  @ApiProperty({
    description: 'Type of recommendation',
    enum: ['tokenization', 'recurring', 'general'],
  })
  type!: 'tokenization' | 'recurring' | 'general';

  @ApiProperty({
    description: 'Priority level',
    enum: ['high', 'medium', 'low'],
  })
  priority!: 'high' | 'medium' | 'low';

  @ApiProperty({ description: 'Recommendation title' })
  title!: string;

  @ApiProperty({ description: 'Detailed description' })
  description!: string;

  @ApiProperty({ description: 'Expected impact of implementing this recommendation' })
  expectedImpact!: string;
}

export class PotentialImprovementsDto {
  @ApiProperty({ description: 'Estimated success rate increase percentage' })
  estimatedSuccessRateIncrease!: number;

  @ApiProperty({ description: 'Estimated processing time reduction percentage' })
  estimatedProcessingTimeReduction!: number;

  @ApiProperty({ description: 'Estimated manual work reduction percentage' })
  estimatedManualWorkReduction!: number;
}

export class BillingOptimizationAnalysisDto {
  @ApiProperty({
    description: 'Current payment method distribution',
    type: 'object',
    properties: {
      tokenized: { type: 'number', description: 'Percentage using tokenized payments' },
      recurring: { type: 'number', description: 'Percentage using recurring payments' },
      regular: { type: 'number', description: 'Percentage using regular payments' },
    },
  })
  currentDistribution!: {
    tokenized: number;
    recurring: number;
    regular: number;
  };

  @ApiProperty({
    description: 'Optimization recommendations',
    type: [OptimizationRecommendationDto],
  })
  recommendations!: OptimizationRecommendationDto[];

  @ApiProperty({
    description: 'Potential improvements from optimization',
    type: PotentialImprovementsDto,
  })
  potentialImprovements!: PotentialImprovementsDto;
}

export class BillingStrategyDto {
  @ApiProperty({ description: 'Billing strategy name' })
  strategy!: string;

  @ApiProperty({ description: 'Number of subscriptions using this strategy' })
  count!: number;

  @ApiProperty({ description: 'Percentage of total subscriptions' })
  percentage!: number;

  @ApiProperty({ description: 'Average success rate for this strategy' })
  averageSuccessRate!: number;
}

export class StatusBreakdownDto {
  @ApiProperty({ description: 'Subscription status' })
  status!: string;

  @ApiProperty({ description: 'Number of subscriptions with this status' })
  count!: number;

  @ApiProperty({
    description: 'Billing strategies used by subscriptions with this status',
    type: 'object',
  } as any)
  strategies!: Record<string, number>;
}

export class SubscriptionBillingStrategiesDto {
  @ApiProperty({ description: 'Total number of subscriptions' })
  totalSubscriptions!: number;

  @ApiProperty({
    description: 'Billing strategies breakdown',
    type: [BillingStrategyDto],
  })
  billingStrategies!: BillingStrategyDto[];

  @ApiProperty({
    description: 'Status breakdown by billing strategy',
    type: [StatusBreakdownDto],
    required: false,
  })
  statusBreakdown?: StatusBreakdownDto[];
}

export class TriggerResponseDto {
  @ApiProperty({ description: 'Success message' })
  message!: string;
}
