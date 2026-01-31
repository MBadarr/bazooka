import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PaymentPollingResultDto {
  @ApiProperty({ description: 'Total number of subscriptions checked' })
  totalChecked!: number;

  @ApiProperty({ description: 'Number of subscriptions with status updates' })
  statusUpdated!: number;

  @ApiProperty({ description: 'Number of subscriptions with no changes required' })
  noChangeRequired!: number;

  @ApiProperty({
    description: 'List of errors encountered during polling',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        subscriptionId: { type: 'string' },
        invoiceId: { type: 'string' },
        error: { type: 'string' },
      },
    },
  })
  errors!: Array<{
    subscriptionId: string;
    invoiceId?: string;
    error: string;
  }>;

  @ApiProperty({ description: 'Total polling duration in milliseconds' })
  pollingDuration!: number;
}

export class PaymentStatusCheckResultDto {
  @ApiProperty({ description: 'Subscription ID that was checked' })
  subscriptionId!: string;

  @ApiProperty({ description: 'Whether the status check was performed' })
  statusChecked!: boolean;

  @ApiProperty({ description: 'Whether the subscription status was updated' })
  statusUpdated!: boolean;

  @ApiPropertyOptional({ description: 'Current subscription status' })
  currentStatus?: string;

  @ApiPropertyOptional({ description: 'Payment status from MyFatoorah' })
  paymentStatus?: string;

  @ApiPropertyOptional({ description: 'Error message if check failed' })
  error?: string;
}

export class PaymentPollingStatisticsDto {
  @ApiProperty({ description: 'Total number of polling runs' })
  totalPollingRuns!: number;

  @ApiProperty({ description: 'Total subscriptions checked across all runs' })
  totalSubscriptionsChecked!: number;

  @ApiProperty({ description: 'Total status updates made' })
  totalStatusUpdates!: number;

  @ApiProperty({ description: 'Average polling duration in milliseconds' })
  averagePollingDuration!: number;

  @ApiProperty({ description: 'Error rate percentage' })
  errorRate!: number;

  @ApiPropertyOptional({ description: 'Timestamp of last polling run' })
  lastPollingRun?: Date;

  @ApiProperty({
    description: 'Recent errors from polling operations',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        timestamp: { type: 'string', format: 'date-time' },
        subscriptionId: { type: 'string' },
        error: { type: 'string' },
      },
    },
  })
  recentErrors!: Array<{
    timestamp: Date;
    subscriptionId: string;
    error: string;
  }>;
}

export class PaymentPollingHealthDto {
  @ApiProperty({
    description: 'Overall health status of polling service',
    enum: ['healthy', 'degraded', 'unhealthy'],
  })
  status!: 'healthy' | 'degraded' | 'unhealthy';

  @ApiPropertyOptional({ description: 'Timestamp of last polling run' })
  lastPollingRun?: Date;

  @ApiProperty({ description: 'Number of subscriptions with pending payments' })
  pendingSubscriptions!: number;

  @ApiProperty({ description: 'Recent error rate percentage' })
  recentErrorRate!: number;

  @ApiProperty({ description: 'Whether MyFatoorah API is accessible' })
  apiConnectivity!: boolean;
}

export class BulkPaymentCheckResultDto {
  @ApiProperty({ description: 'Total number of subscriptions checked' })
  totalChecked!: number;

  @ApiProperty({ description: 'Number of subscriptions with status updates' })
  statusUpdated!: number;

  @ApiProperty({
    description: 'List of errors encountered',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        subscriptionId: { type: 'string' },
        error: { type: 'string' },
      },
    },
  })
  errors!: Array<{
    subscriptionId: string;
    error: string;
  }>;
}

export class EnhancedBillingWithVerificationDto {
  @ApiProperty({ description: 'Number of subscriptions processed for billing' })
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
    type: 'array',
    items: {
      type: 'object',
      properties: {
        subscriptionId: { type: 'string' },
        error: { type: 'string' },
        billingStrategy: { type: 'string' },
      },
    },
  })
  errors!: Array<{
    subscriptionId: string;
    error: string;
    billingStrategy: string;
  }>;

  @ApiProperty({
    description: 'Payment verification results',
    type: 'object',
    properties: {
      totalChecked: { type: 'number' },
      statusUpdated: { type: 'number' },
      noChangeRequired: { type: 'number' },
    },
  })
  verificationResult!: {
    totalChecked: number;
    statusUpdated: number;
    noChangeRequired: number;
  };
}

export class MyFatoorahPaymentStatusDto {
  @ApiProperty({ description: 'Whether the API call was successful' })
  isSuccess!: boolean;

  @ApiProperty({ description: 'Response message from MyFatoorah' })
  message!: string;

  @ApiPropertyOptional({ description: 'Invoice status from MyFatoorah' })
  invoiceStatus?: string;

  @ApiPropertyOptional({ description: 'Invoice value' })
  invoiceValue?: number;

  @ApiPropertyOptional({ description: 'Customer reference ID' })
  customerReference?: string;

  @ApiProperty({
    description: 'Payment transactions',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        paymentId: { type: 'string' },
        transactionStatus: { type: 'string' },
        transactionValue: { type: 'number' },
        paymentGateway: { type: 'string' },
        transactionDate: { type: 'string' },
      },
    },
  })
  transactions!: Array<{
    paymentId: string;
    transactionStatus: string;
    transactionValue: number;
    paymentGateway: string;
    transactionDate: string;
  }>;
}

export class PaymentReconciliationResultDto {
  @ApiProperty({ description: 'Total number of payments processed' })
  totalProcessed!: number;

  @ApiProperty({ description: 'Number of payments with status updates' })
  statusUpdated!: number;

  @ApiProperty({ description: 'Number of payments with no changes required' })
  noChangeRequired!: number;

  @ApiProperty({ description: 'Number of errors encountered' })
  errors!: number;

  @ApiProperty({ description: 'Total reconciliation duration in milliseconds' })
  reconciliationDuration!: number;

  @ApiProperty({
    description: 'Summary of payment statuses',
    type: 'object',
    properties: {
      successfulPayments: { type: 'number' },
      failedPayments: { type: 'number' },
      pendingPayments: { type: 'number' },
      cancelledPayments: { type: 'number' },
      refundedPayments: { type: 'number' },
    },
  })
  summary!: {
    successfulPayments: number;
    failedPayments: number;
    pendingPayments: number;
    cancelledPayments: number;
    refundedPayments: number;
  };
}

export class PendingSubscriptionDto {
  @ApiProperty({ description: 'Subscription ID' })
  subscriptionId!: string;

  @ApiProperty({ description: 'Vendor ID' })
  vendorId!: string;

  @ApiProperty({ description: 'Current subscription status' })
  status!: string;

  @ApiPropertyOptional({ description: 'Pending payment URL' })
  pendingPaymentUrl?: string;

  @ApiPropertyOptional({ description: 'Pending payment invoice ID' })
  pendingPaymentInvoiceId?: string;

  @ApiPropertyOptional({ description: 'When pending payment was created' })
  pendingPaymentCreatedAt?: Date;

  @ApiPropertyOptional({ description: 'Last payment attempt timestamp' })
  lastPaymentAttempt?: Date;

  @ApiProperty({ description: 'Number of failed payment attempts' })
  failedPaymentCount!: number;
}

export class PendingSubscriptionsResponseDto {
  @ApiProperty({
    description: 'List of subscriptions with pending payments',
    type: [PendingSubscriptionDto],
  })
  subscriptions!: PendingSubscriptionDto[];

  @ApiProperty({ description: 'Total number of pending subscriptions' })
  total!: number;
}
