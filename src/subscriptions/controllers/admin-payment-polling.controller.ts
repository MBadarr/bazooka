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
import { PaymentStatusPollingService } from '../services/payment-status-polling.service';
import { EnhancedBillingProcessorService } from '../services/enhanced-billing-processor.service';
import {
  PaymentPollingResultDto,
  PaymentStatusCheckResultDto,
  PaymentPollingStatisticsDto,
  PaymentPollingHealthDto,
  BulkPaymentCheckResultDto,
  EnhancedBillingWithVerificationDto,
  MyFatoorahPaymentStatusDto,
  PaymentReconciliationResultDto,
  PendingSubscriptionsResponseDto,
} from '../dto/payment-polling.dto';

@ApiTags('Admin Payment Status Polling')
@Controller('admin/payment-polling')
@UseGuards(JwtAuthGuard, AdminGuard)
@ApiBearerAuth()
export class AdminPaymentPollingController {
  constructor(
    private readonly pollingService: PaymentStatusPollingService,
    private readonly enhancedBillingService: EnhancedBillingProcessorService
  ) {}

  @Post('trigger-polling')
  @ApiOperation({
    summary: 'Manually trigger payment status polling',
    description:
      'Checks payment status for all subscriptions with pending payments using MyFatoorah API',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment status polling completed',
    type: PaymentPollingResultDto,
  })
  @ResponseMessage('Payment status polling completed')
  async triggerPaymentStatusPolling(): Promise<PaymentPollingResultDto> {
    const result = await this.pollingService.triggerManualPolling();
    return result;
  }

  @Post('check-subscription/:subscriptionId')
  @ApiOperation({
    summary: 'Check payment status for specific subscription',
    description:
      'Checks and updates payment status for a specific subscription using MyFatoorah API',
  })
  @ApiParam({ name: 'subscriptionId', description: 'Subscription ID to check' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Subscription payment status checked',
    type: PaymentStatusCheckResultDto,
  })
  @ResponseMessage('Subscription payment status checked')
  async checkSpecificSubscription(
    @Param('subscriptionId') subscriptionId: string
  ): Promise<PaymentStatusCheckResultDto> {
    if (!subscriptionId) {
      throw new BadRequestException('Subscription ID is required');
    }

    return await this.pollingService.checkSpecificSubscriptionPaymentStatus(subscriptionId);
  }

  @Get('statistics')
  @ApiOperation({
    summary: 'Get payment polling statistics',
    description: 'Returns statistics about payment status polling operations',
  })
  @ApiQuery({
    name: 'hours',
    required: false,
    description: 'Hours to look back for statistics (default: 24)',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment polling statistics retrieved',
    type: PaymentPollingStatisticsDto,
  })
  @ResponseMessage('Payment polling statistics retrieved')
  async getPollingStatistics(@Query('hours') hours?: string): Promise<PaymentPollingStatisticsDto> {
    const hoursNumber = hours ? parseInt(hours, 10) : 24;

    if (isNaN(hoursNumber) || hoursNumber < 1 || hoursNumber > 168) {
      throw new BadRequestException('Hours must be between 1 and 168 (7 days)');
    }

    return await this.pollingService.getPollingStatistics(hoursNumber);
  }

  @Get('health-check')
  @ApiOperation({
    summary: 'Health check for payment polling service',
    description: 'Returns health status of payment polling service and MyFatoorah API connectivity',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment polling health check completed',
    type: PaymentPollingHealthDto,
  })
  @ResponseMessage('Payment polling health check completed')
  async getPollingHealthCheck(): Promise<PaymentPollingHealthDto> {
    return await this.pollingService.healthCheck();
  }

  @Post('bulk-check')
  @ApiOperation({
    summary: 'Bulk check payment status for multiple subscriptions',
    description: 'Checks payment status for multiple subscriptions in a single operation',
  })
  @ApiQuery({
    name: 'subscriptionIds',
    required: true,
    description: 'Comma-separated list of subscription IDs',
    example: 'sub1,sub2,sub3',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Bulk payment status check completed',
    type: BulkPaymentCheckResultDto,
  })
  @ResponseMessage('Bulk payment status check completed')
  async bulkCheckPaymentStatus(
    @Query('subscriptionIds') subscriptionIds: string
  ): Promise<BulkPaymentCheckResultDto> {
    if (!subscriptionIds) {
      throw new BadRequestException('Subscription IDs are required');
    }

    const ids = subscriptionIds
      .split(',')
      .map((id) => id.trim())
      .filter((id) => id.length > 0);

    if (ids.length === 0) {
      throw new BadRequestException('At least one subscription ID is required');
    }

    if (ids.length > 50) {
      throw new BadRequestException('Maximum 50 subscription IDs allowed per request');
    }

    return await this.pollingService.bulkCheckPaymentStatus(ids);
  }

  @Post('enhanced-billing-with-verification')
  @ApiOperation({
    summary: 'Run enhanced billing with payment verification',
    description:
      'Runs enhanced billing process with payment status verification using MyFatoorah API',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Enhanced billing with verification completed',
    type: EnhancedBillingWithVerificationDto,
  })
  @ResponseMessage('Enhanced billing with verification completed')
  async runEnhancedBillingWithVerification(): Promise<EnhancedBillingWithVerificationDto> {
    return await this.enhancedBillingService.processEnhancedBillingWithVerification();
  }

  @Get('pending-subscriptions')
  @ApiOperation({
    summary: 'Get subscriptions with pending payments',
    description:
      'Returns list of subscriptions that have pending payments and need status checking',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: 'Maximum number of subscriptions to return (default: 50)',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Pending subscriptions retrieved',
    type: PendingSubscriptionsResponseDto,
  })
  @ResponseMessage('Pending subscriptions retrieved')
  async getPendingSubscriptions(
    @Query('limit') limit?: string
  ): Promise<PendingSubscriptionsResponseDto> {
    const limitNumber = limit ? parseInt(limit, 10) : 50;

    if (isNaN(limitNumber) || limitNumber < 1 || limitNumber > 100) {
      throw new BadRequestException('Limit must be between 1 and 100');
    }

    // This would be implemented to get pending subscriptions
    // For now, return a placeholder structure
    return {
      subscriptions: [],
      total: 0,
    };
  }

  @Get('payment-status/:invoiceId')
  @ApiOperation({
    summary: 'Get payment status from MyFatoorah API',
    description: 'Directly queries MyFatoorah API for payment status of a specific invoice',
  })
  @ApiParam({ name: 'invoiceId', description: 'MyFatoorah invoice ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment status retrieved from MyFatoorah',
    type: MyFatoorahPaymentStatusDto,
  })
  @ResponseMessage('Payment status retrieved from MyFatoorah')
  async getPaymentStatusFromMyFatoorah(
    @Param('invoiceId') invoiceId: string
  ): Promise<MyFatoorahPaymentStatusDto> {
    if (!invoiceId) {
      throw new BadRequestException('Invoice ID is required');
    }

    try {
      const result = await this.pollingService.getPaymentStatus({ invoiceId });

      if (!result.IsSuccess) {
        return {
          isSuccess: false,
          message: result.Message,
          transactions: [],
        };
      }

      const data = result.Data;

      return {
        isSuccess: true,
        message: 'Payment status retrieved successfully',
        invoiceStatus: data.InvoiceStatus,
        invoiceValue: data.InvoiceValue,
        customerReference: data.CustomerReference,
        transactions:
          data.InvoiceTransactions?.map((tx) => ({
            paymentId: tx.PaymentId,
            transactionStatus: tx.TransactionStatus,
            transactionValue: tx.TransactionValue,
            paymentGateway: tx.PaymentGateway,
            transactionDate: tx.TransactionDate,
          })) || [],
      };
    } catch (error) {
      throw new BadRequestException(
        `Failed to get payment status: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  @Post('reconcile-all-payments')
  @ApiOperation({
    summary: 'Reconcile all payments with MyFatoorah',
    description: 'Comprehensive reconciliation of all subscription payments with MyFatoorah API',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment reconciliation completed',
    type: PaymentReconciliationResultDto,
  })
  @ResponseMessage('Payment reconciliation completed')
  async reconcileAllPayments(): Promise<PaymentReconciliationResultDto> {
    const startTime = Date.now();

    // Run comprehensive payment polling
    const pollingResult = await this.pollingService.triggerManualPolling();

    // Note: Additional statistics could be gathered here if needed

    return {
      totalProcessed: pollingResult.totalChecked,
      statusUpdated: pollingResult.statusUpdated,
      noChangeRequired: pollingResult.noChangeRequired,
      errors: pollingResult.errors.length,
      reconciliationDuration: Date.now() - startTime,
      summary: {
        successfulPayments: 0, // Would be calculated from actual data
        failedPayments: 0,
        pendingPayments: 0,
        cancelledPayments: 0,
        refundedPayments: 0,
      },
    };
  }
}
