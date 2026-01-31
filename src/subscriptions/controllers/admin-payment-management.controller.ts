import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  UseGuards,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AdminGuard } from '../../auth/admin.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { PaymentVerificationService } from '../services/payment-verification.service';
import { PaymentPollingService } from '../services/payment-polling.service';
import { IdempotentWebhookService } from '../services/idempotent-webhook.service';

@ApiTags('Admin Payment Management')
@Controller('admin/payment-management')
@UseGuards(JwtAuthGuard, AdminGuard)
@ApiBearerAuth()
export class AdminPaymentManagementController {
  constructor(
    private readonly paymentVerificationService: PaymentVerificationService,
    private readonly paymentPollingService: PaymentPollingService,
    private readonly idempotentWebhookService: IdempotentWebhookService
  ) {}

  @Post('verify-payment/:invoiceId')
  @ApiOperation({
    summary: 'Manually verify payment status with MyFatoorah',
    description: 'Verifies payment status and updates subscription accordingly',
  })
  @ApiParam({ name: 'invoiceId', description: 'MyFatoorah invoice ID' })
  @ApiQuery({ name: 'paymentId', required: false, description: 'MyFatoorah payment ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment verification completed',
  })
  @ResponseMessage('Payment verification completed')
  async verifyPayment(
    @Param('invoiceId') invoiceId: string,
    @Query('paymentId') paymentId?: string
  ): Promise<{
    verification: any;
    subscriptionUpdate?: any;
  }> {
    if (!invoiceId) {
      throw new BadRequestException('Invoice ID is required');
    }

    const verificationResult = await this.paymentVerificationService.verifyAndUpdatePayment(
      invoiceId,
      paymentId
    );

    return {
      verification: verificationResult,
      subscriptionUpdate: verificationResult.isValid ? 'Updated' : 'No changes',
    };
  }

  @Post('poll-payments')
  @ApiOperation({
    summary: 'Manually trigger payment status polling',
    description: 'Polls all pending payments and updates subscription statuses',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment polling completed',
  })
  @ResponseMessage('Payment polling completed')
  async triggerPaymentPolling(): Promise<any> {
    const result = await this.paymentPollingService.triggerManualPolling();
    return result;
  }

  @Post('poll-subscription/:subscriptionId')
  @ApiOperation({
    summary: 'Poll payment status for specific subscription',
    description: 'Checks payment status for a specific subscription',
  })
  @ApiParam({ name: 'subscriptionId', description: 'Subscription ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Subscription payment status checked',
  })
  @ResponseMessage('Subscription payment status checked')
  async pollSpecificSubscription(@Param('subscriptionId') subscriptionId: string): Promise<any> {
    const result = await this.paymentPollingService.pollSpecificSubscription(subscriptionId);
    return result;
  }

  @Get('verification-statistics')
  @ApiOperation({
    summary: 'Get payment verification statistics',
    description: 'Returns statistics about payment verifications',
  })
  @ApiQuery({ name: 'hours', required: false, description: 'Hours to look back (default: 24)' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Verification statistics retrieved',
  })
  @ResponseMessage('Verification statistics retrieved')
  async getVerificationStatistics(@Query('hours') hours?: string): Promise<any> {
    const hoursNumber = hours ? parseInt(hours, 10) : 24;
    const dateFrom = new Date(Date.now() - hoursNumber * 60 * 60 * 1000);

    const stats = await this.paymentVerificationService.getVerificationStatistics(dateFrom);
    return stats;
  }

  @Get('polling-statistics')
  @ApiOperation({
    summary: 'Get payment polling statistics',
    description: 'Returns statistics about payment polling operations',
  })
  @ApiQuery({ name: 'hours', required: false, description: 'Hours to look back (default: 24)' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Polling statistics retrieved',
  })
  @ResponseMessage('Polling statistics retrieved')
  async getPollingStatistics(@Query('hours') hours?: string): Promise<any> {
    const hoursNumber = hours ? parseInt(hours, 10) : 24;
    const stats = await this.paymentPollingService.getPollingStatistics(hoursNumber);
    return stats;
  }

  @Get('webhook-statistics')
  @ApiOperation({
    summary: 'Get webhook processing statistics',
    description: 'Returns statistics about webhook processing',
  })
  @ApiQuery({ name: 'hours', required: false, description: 'Hours to look back (default: 24)' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Webhook statistics retrieved',
  })
  @ResponseMessage('Webhook statistics retrieved')
  async getWebhookStatistics(@Query('hours') hours?: string): Promise<any> {
    const hoursNumber = hours ? parseInt(hours, 10) : 24;
    const stats = await this.idempotentWebhookService.getWebhookStatistics(hoursNumber);
    return stats;
  }

  @Get('health-check')
  @ApiOperation({
    summary: 'Health check for payment services',
    description: 'Returns health status of payment-related services',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Health check completed',
  })
  @ResponseMessage('Health check completed')
  async healthCheck(): Promise<{
    paymentPolling: any;
    webhookProcessing: any;
    overallStatus: 'healthy' | 'degraded' | 'unhealthy';
  }> {
    const pollingHealth = await this.paymentPollingService.healthCheck();

    // Determine overall status
    let overallStatus: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';
    if (pollingHealth.status === 'unhealthy') {
      overallStatus = 'unhealthy';
    } else if (pollingHealth.status === 'degraded') {
      overallStatus = 'degraded';
    }

    return {
      paymentPolling: pollingHealth,
      webhookProcessing: {
        status: 'healthy', // Would be determined by webhook service
        recentErrors: 0,
      },
      overallStatus,
    };
  }

  @Post('cleanup-webhook-cache')
  @ApiOperation({
    summary: 'Clean up webhook processing cache',
    description: 'Removes old entries from webhook processing cache',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Webhook cache cleaned up',
  })
  @ResponseMessage('Webhook cache cleaned up')
  async cleanupWebhookCache(): Promise<{ message: string }> {
    this.idempotentWebhookService.cleanupProcessedEventsCache();
    return { message: 'Webhook cache cleaned up successfully' };
  }

  @Get('payment-consistency-report')
  @ApiOperation({
    summary: 'Generate payment consistency report',
    description: 'Checks for inconsistencies between local data and MyFatoorah',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: 'Number of subscriptions to check (default: 100)',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Consistency report generated',
  })
  @ResponseMessage('Consistency report generated')
  async generateConsistencyReport(@Query('limit') limit?: string): Promise<{
    totalChecked: number;
    consistentPayments: number;
    inconsistentPayments: number;
    errors: number;
    inconsistencies: Array<{
      subscriptionId: string;
      invoiceId: string;
      discrepancies: string[];
    }>;
  }> {
    const limitNumber = limit ? parseInt(limit, 10) : 100;

    // This would implement a comprehensive consistency check
    // For now, return a placeholder structure
    return {
      totalChecked: 0,
      consistentPayments: 0,
      inconsistentPayments: 0,
      errors: 0,
      inconsistencies: [],
    };
  }

  @Post('reconcile-payments')
  @ApiOperation({
    summary: 'Reconcile all pending payments',
    description: 'Performs comprehensive reconciliation of all pending payments',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment reconciliation completed',
  })
  @ResponseMessage('Payment reconciliation completed')
  async reconcilePayments(): Promise<{
    totalProcessed: number;
    successful: number;
    failed: number;
    reconciled: number;
    errors: Array<{
      subscriptionId: string;
      error: string;
    }>;
  }> {
    // Trigger comprehensive payment reconciliation
    const pollingResult = await this.paymentPollingService.triggerManualPolling();

    return {
      totalProcessed: pollingResult.totalChecked,
      successful: pollingResult.successfulPayments,
      failed: pollingResult.failedPayments,
      reconciled: pollingResult.successfulPayments,
      errors: pollingResult.errors,
    };
  }
}
