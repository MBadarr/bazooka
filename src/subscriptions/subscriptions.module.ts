import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import {
  SubscriptionPlan,
  SubscriptionPlanSchema,
  VendorSubscription,
  VendorSubscriptionSchema,
  Invoice,
  InvoiceSchema,
  PaymentMethod,
  PaymentMethodSchema,
  SubscriptionAuditLog,
  SubscriptionAuditLogSchema,
} from './schemas';
import {
  SubscriptionPlansService,
  SubscriptionsService,
  InvoicesService,
  BillingProcessorService,
  PaymentMethodsService,
  WebhookEventProcessorService,
  SubscriptionAnalyticsService,
  SubscriptionErrorLoggerService,
  SubscriptionFeatureAccessService,
  AdminVendorSubscriptionsService,
} from './services';
import { EnhancedBillingProcessorService } from './services/enhanced-billing-processor.service';
import { SubscriptionStatusManagerService } from './services/subscription-status-manager.service';
import { PaymentStatusPollingService } from './services/payment-status-polling.service';
import {
  AdminSubscriptionPlansController,
  VendorSubscriptionsController,
  AdminInvoicesController,
  VendorInvoicesController,
  AdminPaymentMethodsController,
  VendorPaymentMethodsController,
  SubscriptionWebhooksController,
  AdminAnalyticsController,
  VendorFeatureAccessController,
  AdminVendorSubscriptionsController,
} from './controllers';
import { AdminEnhancedBillingController } from './controllers/admin-enhanced-billing.controller';
import { AdminPaymentPollingController } from './controllers/admin-payment-polling.controller';
import { VendorPaymentDashboardController } from './controllers/vendor-payment-dashboard.controller';
import { AdminPaymentManagementController } from './controllers/admin-payment-management.controller';
import { PaymentVerificationService } from './services/payment-verification.service';
import { PaymentPollingService } from './services/payment-polling.service';
import { IdempotentWebhookService } from './services/idempotent-webhook.service';
import { MyFatoorahTokenizationService } from '../payments/services/myfatoorah-tokenization.service';
import { MyFatoorahRecurringPaymentService } from '../payments/services/myfatoorah-recurring-payment.service';
import { VendorTokenizedPaymentsController } from './controllers/vendor-tokenized-payments.controller';
import {
  BillingProcessorJob,
  EnhancedBillingProcessorJob,
  PaymentRetryHandlerJob,
  TrialExpiryProcessorJob,
  AnalyticsAggregatorJob,
} from './jobs';
import {
  SubscriptionOwnershipGuard,
  CheckoutRateLimitGuard,
  AdminAuditGuard,
  FeatureAccessGuard,
} from './guards';
import { SubscriptionExceptionFilter } from './filters/subscription-exception.filter';
import { SubscriptionPlansSeedService } from './seeds/subscription-plans.seed';
import { MyFatoorahModule } from '../payments/myfatoorah.module';
import { RedisModule } from '../redis/redis.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentNotificationService } from './services/payment-notification.service';

@Module({
  imports: [
    ConfigModule,
    MongooseModule.forFeature([
      { name: SubscriptionPlan.name, schema: SubscriptionPlanSchema },
      { name: VendorSubscription.name, schema: VendorSubscriptionSchema },
      { name: Invoice.name, schema: InvoiceSchema },
      { name: PaymentMethod.name, schema: PaymentMethodSchema },
      { name: SubscriptionAuditLog.name, schema: SubscriptionAuditLogSchema },
    ]),
    ScheduleModule.forRoot(),
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        connection: {
          host: configService.get('REDIS_HOST', '127.0.0.1'),
          port: configService.get('REDIS_PORT', 6379),
          password: configService.get('REDIS_PASSWORD'),
          db: configService.get('REDIS_DB', 0),
          // Parse REDIS_URL if provided
          ...(configService.get('REDIS_URL') && {
            ...parseRedisUrl(configService.get('REDIS_URL')!),
          }),
        },
        defaultJobOptions: {
          removeOnComplete: 100,
          removeOnFail: 50,
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
        },
      }),
      inject: [ConfigService],
    }),
    BullModule.registerQueue(
      { name: 'subscription-billing' },
      { name: 'subscription-analytics' },
      { name: 'subscription-notifications' }
    ),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),
    forwardRef(() => MyFatoorahModule),
    RedisModule,
    NotificationsModule,
  ],
  controllers: [
    AdminSubscriptionPlansController,
    VendorSubscriptionsController,
    AdminInvoicesController,
    VendorInvoicesController,
    AdminPaymentMethodsController,
    VendorPaymentMethodsController,
    SubscriptionWebhooksController,
    AdminAnalyticsController,
    VendorFeatureAccessController,
    AdminVendorSubscriptionsController,
    VendorPaymentDashboardController,
    AdminPaymentManagementController,
    VendorTokenizedPaymentsController,
    AdminEnhancedBillingController,
    AdminPaymentPollingController,
  ],
  providers: [
    SubscriptionPlansService,
    SubscriptionsService,
    InvoicesService,
    BillingProcessorService,
    EnhancedBillingProcessorService,
    PaymentMethodsService,
    WebhookEventProcessorService,
    SubscriptionAnalyticsService,
    SubscriptionErrorLoggerService,
    SubscriptionFeatureAccessService,
    SubscriptionStatusManagerService,
    PaymentStatusPollingService,
    AdminVendorSubscriptionsService,
    PaymentNotificationService,
    SubscriptionPlansSeedService,
    // Payment Verification Services
    PaymentVerificationService,
    PaymentPollingService,
    IdempotentWebhookService,
    // MyFatoorah Advanced Services
    MyFatoorahTokenizationService,
    MyFatoorahRecurringPaymentService,
    // Guards
    SubscriptionOwnershipGuard,
    CheckoutRateLimitGuard,
    AdminAuditGuard,
    FeatureAccessGuard,
    // Filters
    SubscriptionExceptionFilter,
    // Background Jobs
    BillingProcessorJob,
    EnhancedBillingProcessorJob,
    PaymentRetryHandlerJob,
    TrialExpiryProcessorJob,
    AnalyticsAggregatorJob,
  ],
  exports: [
    MongooseModule,
    SubscriptionPlansService,
    SubscriptionsService,
    InvoicesService,
    BillingProcessorService,
    EnhancedBillingProcessorService,
    PaymentMethodsService,
    WebhookEventProcessorService,
    SubscriptionAnalyticsService,
    SubscriptionErrorLoggerService,
    SubscriptionFeatureAccessService,
    SubscriptionStatusManagerService,
    PaymentStatusPollingService,
    AdminVendorSubscriptionsService,
    PaymentNotificationService,
    // Payment Verification Services
    PaymentVerificationService,
    PaymentPollingService,
    IdempotentWebhookService,
    // MyFatoorah Advanced Services
    MyFatoorahTokenizationService,
    MyFatoorahRecurringPaymentService,
    // Guards
    SubscriptionOwnershipGuard,
    CheckoutRateLimitGuard,
    AdminAuditGuard,
    FeatureAccessGuard,
    // Filters
    SubscriptionExceptionFilter,
    // Background Jobs (for manual triggering)
    BillingProcessorJob,
    EnhancedBillingProcessorJob,
    PaymentRetryHandlerJob,
    TrialExpiryProcessorJob,
    AnalyticsAggregatorJob,
  ],
})
export class SubscriptionsModule {}

function parseRedisUrl(url: string) {
  try {
    const parsed = new URL(url);
    return {
      host: parsed.hostname,
      port: parseInt(parsed.port) || 6379,
      password: parsed.password || undefined,
      db: parsed.pathname ? parseInt(parsed.pathname.slice(1)) || 0 : 0,
    };
  } catch {
    return {};
  }
}
