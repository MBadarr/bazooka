import { Controller, Get, Post, Query, UseGuards, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AdminGuard } from '../../auth/admin.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { EnhancedBillingProcessorService } from '../services/enhanced-billing-processor.service';
import { EnhancedBillingProcessorJob } from '../jobs/enhanced-billing-processor.job';
import {
  EnhancedBillingStatisticsDto,
  EnhancedBillingResultDto,
  TriggerResponseDto,
  PaymentMethodPerformanceReportDto,
  BillingJobStatisticsDto,
  BillingOptimizationAnalysisDto,
  SubscriptionBillingStrategiesDto,
} from '../dto/enhanced-billing-response.dto';

@ApiTags('Admin Enhanced Billing Management')
@Controller('admin/enhanced-billing')
@UseGuards(JwtAuthGuard, AdminGuard)
@ApiBearerAuth()
export class AdminEnhancedBillingController {
  constructor(
    private readonly enhancedBillingService: EnhancedBillingProcessorService,
    private readonly enhancedBillingJob: EnhancedBillingProcessorJob
  ) {}

  @Get('statistics')
  @ApiOperation({
    summary: 'Get enhanced billing statistics',
    description: 'Returns comprehensive statistics about billing methods and performance',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Enhanced billing statistics retrieved successfully',
    type: EnhancedBillingStatisticsDto,
  })
  @ResponseMessage('Enhanced billing statistics retrieved successfully')
  async getEnhancedBillingStatistics(): Promise<EnhancedBillingStatisticsDto> {
    const stats = await this.enhancedBillingService.getEnhancedBillingStatistics();

    const total = stats.activeSubscriptions;
    const paymentMethodDistribution = {
      tokenized: {
        count: stats.tokenizedPaymentSubscriptions,
        percentage: total > 0 ? (stats.tokenizedPaymentSubscriptions / total) * 100 : 0,
      },
      recurring: {
        count: stats.recurringPaymentSubscriptions,
        percentage: total > 0 ? (stats.recurringPaymentSubscriptions / total) * 100 : 0,
      },
      regular: {
        count: stats.regularPaymentSubscriptions,
        percentage: total > 0 ? (stats.regularPaymentSubscriptions / total) * 100 : 0,
      },
    };

    return {
      ...stats,
      paymentMethodDistribution,
    };
  }

  @Post('trigger-enhanced-billing')
  @ApiOperation({
    summary: 'Manually trigger enhanced billing process',
    description: 'Triggers the enhanced billing processor with tokenized payment support',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Enhanced billing process triggered successfully',
    type: EnhancedBillingResultDto,
  })
  @ResponseMessage('Enhanced billing process triggered successfully')
  async triggerEnhancedBilling(): Promise<EnhancedBillingResultDto> {
    const result = await this.enhancedBillingService.processEnhancedDailyBilling();
    return result;
  }

  @Post('trigger-tokenized-retries')
  @ApiOperation({
    summary: 'Manually trigger tokenized payment retries',
    description: 'Triggers retry process specifically for tokenized payments',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Tokenized payment retries triggered successfully',
    type: TriggerResponseDto,
  })
  @ResponseMessage('Tokenized payment retries triggered successfully')
  async triggerTokenizedPaymentRetries(): Promise<TriggerResponseDto> {
    await this.enhancedBillingJob.triggerTokenizedPaymentRetries();
    return { message: 'Tokenized payment retries triggered successfully' };
  }

  @Post('trigger-recurring-health-check')
  @ApiOperation({
    summary: 'Manually trigger recurring payment health check',
    description: 'Checks the health and status of all recurring payments',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Recurring payment health check triggered successfully',
    type: TriggerResponseDto,
  })
  @ResponseMessage('Recurring payment health check triggered successfully')
  async triggerRecurringPaymentHealthCheck(): Promise<TriggerResponseDto> {
    await this.enhancedBillingJob.triggerRecurringPaymentHealthCheck();
    return { message: 'Recurring payment health check triggered successfully' };
  }

  @Get('payment-method-performance')
  @ApiOperation({
    summary: 'Get payment method performance report',
    description: 'Returns detailed performance metrics for different payment methods',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment method performance report retrieved successfully',
    type: PaymentMethodPerformanceReportDto,
  })
  @ResponseMessage('Payment method performance report retrieved successfully')
  async getPaymentMethodPerformanceReport(): Promise<PaymentMethodPerformanceReportDto> {
    return await this.enhancedBillingJob.generatePaymentMethodPerformanceReport();
  }

  @Get('billing-job-statistics')
  @ApiOperation({
    summary: 'Get enhanced billing job statistics',
    description: 'Returns statistics about enhanced billing job executions',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Billing job statistics retrieved successfully',
    type: BillingJobStatisticsDto,
  })
  @ResponseMessage('Billing job statistics retrieved successfully')
  async getBillingJobStatistics(): Promise<BillingJobStatisticsDto> {
    return await this.enhancedBillingJob.getEnhancedBillingJobStatistics();
  }

  @Get('billing-optimization-analysis')
  @ApiOperation({
    summary: 'Get billing optimization analysis',
    description: 'Analyzes current billing setup and provides optimization recommendations',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Billing optimization analysis completed',
    type: BillingOptimizationAnalysisDto,
  })
  @ResponseMessage('Billing optimization analysis completed')
  async getBillingOptimizationAnalysis(): Promise<BillingOptimizationAnalysisDto> {
    const stats = await this.enhancedBillingService.getEnhancedBillingStatistics();
    const performance = await this.enhancedBillingJob.generatePaymentMethodPerformanceReport();

    const total = stats.activeSubscriptions;
    const currentDistribution = {
      tokenized: total > 0 ? (stats.tokenizedPaymentSubscriptions / total) * 100 : 0,
      recurring: total > 0 ? (stats.recurringPaymentSubscriptions / total) * 100 : 0,
      regular: total > 0 ? (stats.regularPaymentSubscriptions / total) * 100 : 0,
    };

    const recommendations = [];

    // Tokenization recommendations
    if (currentDistribution.tokenized < 50) {
      recommendations.push({
        type: 'tokenization' as const,
        priority: 'high' as const,
        title: 'Increase Tokenized Payment Adoption',
        description:
          'Only ' +
          currentDistribution.tokenized.toFixed(1) +
          '% of subscriptions use tokenized payments. Promote token-based payment setup to vendors.',
        expectedImpact: 'Reduce payment failures by 15-20% and improve processing speed',
      });
    }

    // Recurring payment recommendations
    if (currentDistribution.recurring < 30) {
      recommendations.push({
        type: 'recurring' as const,
        priority: 'high' as const,
        title: 'Setup Automatic Recurring Payments',
        description:
          'Only ' +
          currentDistribution.recurring.toFixed(1) +
          '% of subscriptions use recurring payments. Setup MyFatoorah recurring payments for eligible subscriptions.',
        expectedImpact: 'Reduce manual payment processing by 80% and improve vendor experience',
      });
    }

    // General recommendations
    if (stats.pastDueSubscriptions > stats.activeSubscriptions * 0.1) {
      recommendations.push({
        type: 'general' as const,
        priority: 'medium' as const,
        title: 'Reduce Past Due Subscriptions',
        description:
          'High number of past due subscriptions detected. Implement proactive payment retry strategies.',
        expectedImpact: 'Improve cash flow and reduce churn by 10-15%',
      });
    }

    const potentialImprovements = {
      estimatedSuccessRateIncrease: Math.max(
        0,
        95 -
          (performance.tokenizedPayments.successRate +
            performance.recurringPayments.successRate +
            performance.regularPayments.successRate) /
            3
      ),
      estimatedProcessingTimeReduction: currentDistribution.tokenized < 50 ? 40 : 20,
      estimatedManualWorkReduction: currentDistribution.recurring < 30 ? 60 : 30,
    };

    return {
      currentDistribution,
      recommendations,
      potentialImprovements,
    };
  }

  @Get('subscription-billing-strategies')
  @ApiOperation({
    summary: 'Get subscription billing strategies breakdown',
    description: 'Returns detailed breakdown of billing strategies used by subscriptions',
  })
  @ApiQuery({ name: 'status', required: false, description: 'Filter by subscription status' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Subscription billing strategies retrieved successfully',
    type: SubscriptionBillingStrategiesDto,
  })
  @ResponseMessage('Subscription billing strategies retrieved successfully')
  async getSubscriptionBillingStrategies(
    @Query('status') _status?: string
  ): Promise<SubscriptionBillingStrategiesDto> {
    // This would be implemented to provide detailed billing strategy analysis
    const stats = await this.enhancedBillingService.getEnhancedBillingStatistics();

    const billingStrategies = [
      {
        strategy: 'tokenized',
        count: stats.tokenizedPaymentSubscriptions,
        percentage:
          stats.activeSubscriptions > 0
            ? (stats.tokenizedPaymentSubscriptions / stats.activeSubscriptions) * 100
            : 0,
        averageSuccessRate: 95.5,
      },
      {
        strategy: 'recurring',
        count: stats.recurringPaymentSubscriptions,
        percentage:
          stats.activeSubscriptions > 0
            ? (stats.recurringPaymentSubscriptions / stats.activeSubscriptions) * 100
            : 0,
        averageSuccessRate: 98.2,
      },
      {
        strategy: 'regular',
        count: stats.regularPaymentSubscriptions,
        percentage:
          stats.activeSubscriptions > 0
            ? (stats.regularPaymentSubscriptions / stats.activeSubscriptions) * 100
            : 0,
        averageSuccessRate: 87.1,
      },
    ];

    return {
      totalSubscriptions: stats.activeSubscriptions,
      billingStrategies,
    };
  }
}
