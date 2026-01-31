import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { NotificationsService } from '../../notifications/notifications.service';
import {
  RecipientType,
  NotificationType,
  NotificationPriority,
} from '../../notifications/schemas/system-notification.schema';
import { CreateSystemNotificationDto } from '../../notifications/dto/create-system-notification.dto';
import {
  VendorSubscription,
  VendorSubscriptionDocument,
  SubscriptionPlan,
  SubscriptionPlanDocument,
  Invoice,
  InvoiceDocument,
} from '../schemas';
import { UserRole } from '../../users/schemas/user.enums';
import { BillingCycle } from '../enums/billing-cycle.enum';

export interface PaymentNotificationData {
  vendorId: string;
  subscriptionId: string;
  planName: string;
  amount: number;
  currency: string;
  billingCycle: BillingCycle;
  checkoutUrl?: string;
  paymentType: 'trial_conversion' | 'recurring_billing' | 'payment_failure';
  errorMessage?: string;
  dueDate?: Date;
  expiryDate?: Date;
  invoiceId?: string;
}

export interface CriticalPaymentAlertData {
  message: string;
  details: any;
  alertType: 'high_error_rate' | 'processor_failure' | 'verification_failure';
  affectedSubscriptions?: number;
  errorRate?: number;
  timestamp: Date;
}

@Injectable()
export class PaymentNotificationService {
  private readonly logger = new Logger(PaymentNotificationService.name);

  constructor(
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>,
    private readonly notificationsService: NotificationsService
  ) {}

  /**
   * Send payment required notification to vendor
   */
  async sendPaymentRequiredNotification(data: PaymentNotificationData): Promise<void> {
    try {
      const notification: CreateSystemNotificationDto = {
        recipientType: RecipientType.VENDOR,
        recipientId: data.vendorId,
        notificationType: NotificationType.PAYMENT_REQUIRED,
        title: 'Payment Required',
        message: `Your ${data.planName} subscription payment of ${data.amount} ${data.currency} is due. Please complete payment to continue your subscription.`,
        priority: NotificationPriority.HIGH,
        relatedSubscriptionId: data.subscriptionId,
        relatedInvoiceId: data.invoiceId,
        metadata: {
          planName: data.planName,
          amount: data.amount,
          currency: data.currency,
          billingCycle: data.billingCycle,
          checkoutUrl: data.checkoutUrl,
          paymentType: data.paymentType,
          dueDate: data.dueDate?.toISOString(),
          expiryDate: data.expiryDate?.toISOString(),
        },
      };

      await this.notificationsService.createSystemNotification(notification);
      this.logger.log(`Payment required notification sent to vendor ${data.vendorId}`);
    } catch (error) {
      this.logger.error('Failed to send payment required notification:', error);
    }
  }

  /**
   * Send payment failure notification to vendor
   */
  async sendPaymentFailureNotification(data: PaymentNotificationData): Promise<void> {
    try {
      const notification: CreateSystemNotificationDto = {
        recipientType: RecipientType.VENDOR,
        recipientId: data.vendorId,
        notificationType: NotificationType.PAYMENT_FAILURE,
        title: 'Payment Failed - Action Required',
        message: `Your ${data.planName} subscription payment of ${data.amount} ${data.currency} failed. Please update your payment method and complete payment to continue your subscription.`,
        priority: NotificationPriority.HIGH,
        relatedSubscriptionId: data.subscriptionId,
        relatedInvoiceId: data.invoiceId,
        metadata: {
          planName: data.planName,
          amount: data.amount,
          currency: data.currency,
          billingCycle: data.billingCycle,
          checkoutUrl: data.checkoutUrl,
          paymentType: data.paymentType,
          errorMessage: data.errorMessage,
          expiryDate: data.expiryDate?.toISOString(),
        },
      };

      await this.notificationsService.createSystemNotification(notification);
      this.logger.log(`Payment failure notification sent to vendor ${data.vendorId}`);
    } catch (error) {
      this.logger.error('Failed to send payment failure notification:', error);
    }
  }

  /**
   * Send payment success notification to vendor
   */
  async sendPaymentSuccessNotification(data: PaymentNotificationData): Promise<void> {
    try {
      const notification: CreateSystemNotificationDto = {
        recipientType: RecipientType.VENDOR,
        recipientId: data.vendorId,
        notificationType: NotificationType.PAYMENT_SUCCESS,
        title: 'Payment Successful',
        message: `Your ${data.planName} subscription payment of ${data.amount} ${data.currency} has been processed successfully. Your subscription is now active.`,
        priority: NotificationPriority.NORMAL,
        relatedSubscriptionId: data.subscriptionId,
        relatedInvoiceId: data.invoiceId,
        metadata: {
          planName: data.planName,
          amount: data.amount,
          currency: data.currency,
          billingCycle: data.billingCycle,
          paymentType: data.paymentType,
        },
      };

      await this.notificationsService.createSystemNotification(notification);
      this.logger.log(`Payment success notification sent to vendor ${data.vendorId}`);
    } catch (error) {
      this.logger.error('Failed to send payment success notification:', error);
    }
  }

  /**
   * Send subscription renewed notification to vendor
   */
  async sendSubscriptionRenewedNotification(data: PaymentNotificationData): Promise<void> {
    try {
      const notification: CreateSystemNotificationDto = {
        recipientType: RecipientType.VENDOR,
        recipientId: data.vendorId,
        notificationType: NotificationType.SUBSCRIPTION_RENEWED,
        title: 'Subscription Renewed',
        message: `Your ${
          data.planName
        } subscription has been renewed successfully. Next billing date: ${data.expiryDate?.toLocaleDateString()}.`,
        priority: NotificationPriority.NORMAL,
        relatedSubscriptionId: data.subscriptionId,
        relatedInvoiceId: data.invoiceId,
        metadata: {
          planName: data.planName,
          amount: data.amount,
          currency: data.currency,
          billingCycle: data.billingCycle,
          nextBillingDate: data.expiryDate?.toISOString(),
        },
      };

      await this.notificationsService.createSystemNotification(notification);
      this.logger.log(`Subscription renewed notification sent to vendor ${data.vendorId}`);
    } catch (error) {
      this.logger.error('Failed to send subscription renewed notification:', error);
    }
  }

  /**
   * Send trial expiring notification to vendor
   */
  async sendTrialExpiringNotification(
    vendorId: string,
    subscriptionId: string,
    planName: string,
    expiryDate: Date
  ): Promise<void> {
    try {
      const daysLeft = Math.ceil((expiryDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));

      const notification: CreateSystemNotificationDto = {
        recipientType: RecipientType.VENDOR,
        recipientId: vendorId,
        notificationType: NotificationType.TRIAL_EXPIRING,
        title: 'Trial Expiring Soon',
        message: `Your ${planName} trial expires in ${daysLeft} day${
          daysLeft !== 1 ? 's' : ''
        }. Add a payment method to continue your subscription.`,
        priority: NotificationPriority.HIGH,
        relatedSubscriptionId: subscriptionId,
        metadata: {
          planName,
          expiryDate: expiryDate.toISOString(),
          daysLeft,
        },
      };

      await this.notificationsService.createSystemNotification(notification);
      this.logger.log(`Trial expiring notification sent to vendor ${vendorId}`);
    } catch (error) {
      this.logger.error('Failed to send trial expiring notification:', error);
    }
  }

  /**
   * Send trial expired notification to vendor
   */
  async sendTrialExpiredNotification(
    vendorId: string,
    subscriptionId: string,
    planName: string
  ): Promise<void> {
    try {
      const notification: CreateSystemNotificationDto = {
        recipientType: RecipientType.VENDOR,
        recipientId: vendorId,
        notificationType: NotificationType.TRIAL_EXPIRED,
        title: 'Trial Expired',
        message: `Your ${planName} trial has expired. Your subscription has been cancelled. You can reactivate by subscribing to a plan.`,
        priority: NotificationPriority.HIGH,
        relatedSubscriptionId: subscriptionId,
        metadata: {
          planName,
          expiredAt: new Date().toISOString(),
        },
      };

      await this.notificationsService.createSystemNotification(notification);
      this.logger.log(`Trial expired notification sent to vendor ${vendorId}`);
    } catch (error) {
      this.logger.error('Failed to send trial expired notification:', error);
    }
  }

  /**
   * Send vendor payment failure notification to admins
   */
  async sendVendorPaymentFailureToAdmins(data: PaymentNotificationData): Promise<void> {
    try {
      const adminIds = await this.getAdminUserIds();

      if (adminIds.length === 0) {
        this.logger.warn('No admin users found for vendor payment failure notification');
        return;
      }

      const notifications: CreateSystemNotificationDto[] = adminIds.map((adminId) => ({
        recipientType: RecipientType.ADMIN,
        recipientId: adminId,
        notificationType: NotificationType.VENDOR_PAYMENT_FAILURE,
        title: 'Vendor Payment Failure',
        message: `Vendor subscription payment failed for ${data.planName} (${data.amount} ${data.currency}). Vendor ID: ${data.vendorId}`,
        priority: NotificationPriority.NORMAL,
        relatedSubscriptionId: data.subscriptionId,
        relatedInvoiceId: data.invoiceId,
        relatedUserId: data.vendorId,
        metadata: {
          vendorId: data.vendorId,
          planName: data.planName,
          amount: data.amount,
          currency: data.currency,
          errorMessage: data.errorMessage,
          checkoutUrl: data.checkoutUrl,
        },
      }));

      await this.notificationsService.createSystemNotificationsBatch(notifications);
      this.logger.log(`Vendor payment failure notifications sent to ${adminIds.length} admins`);
    } catch (error) {
      this.logger.error('Failed to send vendor payment failure notifications to admins:', error);
    }
  }

  /**
   * Send subscription expired notification to admins
   */
  async sendSubscriptionExpiredToAdmins(
    vendorId: string,
    subscriptionId: string,
    planName: string,
    reason: string
  ): Promise<void> {
    try {
      const adminIds = await this.getAdminUserIds();

      if (adminIds.length === 0) {
        this.logger.warn('No admin users found for subscription expired notification');
        return;
      }

      const notifications: CreateSystemNotificationDto[] = adminIds.map((adminId) => ({
        recipientType: RecipientType.ADMIN,
        recipientId: adminId,
        notificationType: NotificationType.SUBSCRIPTION_EXPIRED,
        title: 'Vendor Subscription Expired',
        message: `Vendor subscription for ${planName} has expired. Vendor ID: ${vendorId}. Reason: ${reason}`,
        priority: NotificationPriority.NORMAL,
        relatedSubscriptionId: subscriptionId,
        relatedUserId: vendorId,
        metadata: {
          vendorId,
          planName,
          reason,
          expiredAt: new Date().toISOString(),
        },
      }));

      await this.notificationsService.createSystemNotificationsBatch(notifications);
      this.logger.log(`Subscription expired notifications sent to ${adminIds.length} admins`);
    } catch (error) {
      this.logger.error('Failed to send subscription expired notifications to admins:', error);
    }
  }

  /**
   * Send payment inconsistency notification to vendor with checkout URL
   */
  async sendPaymentInconsistencyNotification(
    data: PaymentNotificationData,
    checkoutUrl: string
  ): Promise<void> {
    try {
      const notification: CreateSystemNotificationDto = {
        recipientType: RecipientType.VENDOR,
        recipientId: data.vendorId,
        notificationType: NotificationType.PAYMENT_FAILURE,
        title: 'Payment Issue Detected - Action Required',
        message: `We detected an issue with your ${data.planName} subscription payment. Please complete your payment using this secure link: ${checkoutUrl}. Error details: ${data.errorMessage}`,
        priority: NotificationPriority.HIGH,
        relatedSubscriptionId: data.subscriptionId,
        relatedInvoiceId: data.invoiceId,
        metadata: {
          planName: data.planName,
          amount: data.amount,
          currency: data.currency,
          billingCycle: data.billingCycle,
          checkoutUrl: checkoutUrl,
          paymentType: 'inconsistency_resolution',
          errorMessage: data.errorMessage,
          expiryDate: data.expiryDate?.toISOString(),
          isInconsistencyResolution: true,
        },
      };

      await this.notificationsService.createSystemNotification(notification);
      this.logger.log(`Payment inconsistency notification sent to vendor ${data.vendorId}`);
    } catch (error) {
      this.logger.error('Failed to send payment inconsistency notification:', error);
    }
  }

  /**
   * Send critical payment alert to admins
   */
  async sendCriticalPaymentAlert(alertData: CriticalPaymentAlertData): Promise<void> {
    try {
      const adminIds = await this.getAdminUserIds();

      if (adminIds.length === 0) {
        this.logger.warn('No admin users found for critical payment alert');
        return;
      }

      let notificationType: NotificationType;
      let title: string;

      switch (alertData.alertType) {
        case 'high_error_rate':
          notificationType = NotificationType.HIGH_PAYMENT_ERROR_RATE;
          title = 'High Payment Error Rate Alert';
          break;
        case 'processor_failure':
          notificationType = NotificationType.BILLING_PROCESSOR_ERROR;
          title = 'Billing Processor Failure';
          break;
        case 'verification_failure':
          notificationType = NotificationType.PAYMENT_VERIFICATION_FAILED;
          title = 'Payment Verification Failed';
          break;
        default:
          notificationType = NotificationType.BILLING_PROCESSOR_ERROR;
          title = 'Critical Payment System Alert';
      }

      const notifications: CreateSystemNotificationDto[] = adminIds.map((adminId) => ({
        recipientType: RecipientType.ADMIN,
        recipientId: adminId,
        notificationType,
        title,
        message: `🚨 CRITICAL: ${alertData.message}`,
        priority: NotificationPriority.URGENT,
        metadata: {
          alertType: alertData.alertType,
          details: alertData.details,
          affectedSubscriptions: alertData.affectedSubscriptions,
          errorRate: alertData.errorRate,
          timestamp: alertData.timestamp.toISOString(),
        },
      }));

      await this.notificationsService.createSystemNotificationsBatch(notifications);
      this.logger.log(`Critical payment alert sent to ${adminIds.length} admins`);
    } catch (error) {
      this.logger.error('Failed to send critical payment alert to admins:', error);
    }
  }

  /**
   * Get all admin user IDs for system notifications
   */
  private async getAdminUserIds(): Promise<string[]> {
    try {
      // Import User model dynamically to avoid circular dependency
      const userModel = this.subscriptionModel.db.model('User');

      const adminUsers = await userModel
        .find({
          roles: { $in: [UserRole.ADMIN] },
          status: 'active',
        })
        .select('_id')
        .exec();

      return adminUsers.map((user) => user._id.toString());
    } catch (error) {
      this.logger.error('Failed to get admin user IDs for notifications:', error);
      return [];
    }
  }

  /**
   * Helper method to create payment notification data
   */
  createPaymentNotificationData(
    subscription: VendorSubscriptionDocument,
    plan: SubscriptionPlanDocument,
    paymentType: 'trial_conversion' | 'recurring_billing' | 'payment_failure',
    options: {
      checkoutUrl?: string;
      errorMessage?: string;
      invoiceId?: string;
      dueDate?: Date;
      expiryDate?: Date;
    } = {}
  ): PaymentNotificationData {
    const amount =
      subscription.billing_cycle === BillingCycle.MONTHLY ? plan.monthly_price : plan.yearly_price;

    return {
      vendorId: subscription.vendor_id,
      subscriptionId: (subscription._id as any).toString(),
      planName: plan.name_en,
      amount,
      currency: plan.currency,
      billingCycle: subscription.billing_cycle as BillingCycle,
      paymentType,
      ...options,
    };
  }
}
