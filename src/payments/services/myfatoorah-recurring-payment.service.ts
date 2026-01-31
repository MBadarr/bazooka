import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import axios, { AxiosInstance } from 'axios';
import {
  VendorSubscription,
  VendorSubscriptionDocument,
  SubscriptionPlan,
  SubscriptionPlanDocument,
} from '../../subscriptions/schemas';
import { SubscriptionStatus } from '../../subscriptions/enums/subscription-status.enum';
import { BillingCycle } from '../../subscriptions/enums/billing-cycle.enum';

export interface CreateRecurringPaymentRequest {
  customerReference: string;
  intervalType: 'Days' | 'Weeks' | 'Months' | 'Years';
  intervalValue: number;
  recurringType: 'Custom' | 'Daily' | 'Weekly' | 'Monthly' | 'Yearly';
  invoiceValue: number;
  currencyIso: string;
  description: string;
  customerName?: string;
  customerEmail?: string;
  customerMobile?: string;
  startDate?: string;
  endDate?: string;
  maxRecurringCount?: number;
  paymentMethodId?: number;
  token?: string;
  callBackUrl?: string;
  errorUrl?: string;
  userDefinedField?: string;
}

export interface RecurringPaymentResponse {
  isSuccess: boolean;
  message: string;
  data: {
    recurringId: string;
    customerReference: string;
    intervalType: string;
    intervalValue: number;
    recurringType: string;
    invoiceValue: number;
    currencyIso: string;
    description: string;
    startDate: string;
    endDate?: string;
    maxRecurringCount?: number;
    isActive: boolean;
    createdDate: string;
    nextExecutionDate: string;
    executionCount: number;
  };
}

export interface UpdateRecurringPaymentRequest {
  recurringId: string;
  intervalType?: 'Days' | 'Weeks' | 'Months' | 'Years';
  intervalValue?: number;
  invoiceValue?: number;
  description?: string;
  isActive?: boolean;
  endDate?: string;
  maxRecurringCount?: number;
}

export interface RecurringPaymentExecutionResponse {
  isSuccess: boolean;
  message: string;
  data: {
    recurringId: string;
    executionId: string;
    invoiceId: string;
    invoiceStatus: string;
    invoiceValue: number;
    paidAmount: number;
    executionDate: string;
    nextExecutionDate?: string;
    customerReference: string;
  };
}

@Injectable()
export class MyFatoorahRecurringPaymentService {
  private readonly logger = new Logger(MyFatoorahRecurringPaymentService.name);
  private readonly api: AxiosInstance;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly callbackUrl: string;
  private readonly errorUrl: string;

  /**
   * Remove undefined values from payload
   */
  private cleanPayload(payload: Record<string, unknown>): Record<string, unknown> {
    const cleaned = { ...payload };
    Object.keys(cleaned).forEach((key) => {
      if (cleaned[key] === undefined) {
        delete cleaned[key];
      }
    });
    return cleaned;
  }

  constructor(
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>,
    @InjectModel(SubscriptionPlan.name)
    private planModel: Model<SubscriptionPlanDocument>
  ) {
    this.apiKey = process.env.MYFATOORAH_API_KEY || '';
    const defaultBaseUrl =
      process.env.NODE_ENV === 'production'
        ? 'https://api.myfatoorah.com'
        : 'https://apitest.myfatoorah.com';
    this.baseUrl = (process.env.MYFATOORAH_API_BASE_URL || defaultBaseUrl).replace(/\/$/, '');

    const basePublic =
      process.env.PUBLIC_URL && process.env.PUBLIC_URL.trim() !== ''
        ? process.env.PUBLIC_URL.trim()
        : process.env.FORCE_HTTP === '1' || process.env.DISABLE_HTTPS === '1'
        ? `http://localhost:${process.env.PORT || 3000}`
        : `https://localhost:${process.env.PORT || 3000}`;
    const base = basePublic.replace(/\/$/, '');

    this.callbackUrl = process.env.MYFATOORAH_CALLBACK_URL || `${base}/api/payments/callback`;
    this.errorUrl = process.env.MYFATOORAH_ERROR_URL || `${base}/api/payments/error`;

    this.api = axios.create({
      baseURL: this.baseUrl,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    });
  }

  /**
   * Create recurring payment subscription
   */
  async createRecurringPayment(
    request: CreateRecurringPaymentRequest
  ): Promise<RecurringPaymentResponse> {
    try {
      this.logger.log(`Creating recurring payment for customer: ${request.customerReference}`);

      const payload = {
        CustomerReference: request.customerReference,
        IntervalType: request.intervalType,
        IntervalValue: request.intervalValue,
        RecurringType: request.recurringType,
        InvoiceValue: request.invoiceValue,
        CurrencyIso: request.currencyIso,
        Description: request.description,
        CustomerName: request.customerName,
        CustomerEmail: request.customerEmail,
        CustomerMobile: request.customerMobile,
        StartDate: request.startDate,
        EndDate: request.endDate,
        MaxRecurringCount: request.maxRecurringCount,
        PaymentMethodId: request.paymentMethodId,
        Token: request.token,
        CallBackUrl: request.callBackUrl || this.callbackUrl,
        ErrorUrl: request.errorUrl || this.errorUrl,
        UserDefinedField: request.userDefinedField,
      };

      // Use the correct MyFatoorah recurring payment endpoint
      const response = await this.api.post('/v2/CreateRecurring', this.cleanPayload(payload));
      const data = response.data;

      if (!data.IsSuccess) {
        throw new HttpException(
          `Create recurring payment failed: ${data.Message}`,
          HttpStatus.BAD_REQUEST
        );
      }

      this.logger.log(`Recurring payment created successfully: ${data.Data.RecurringId}`);

      return {
        isSuccess: data.IsSuccess,
        message: data.Message,
        data: {
          recurringId: data.Data.RecurringId,
          customerReference: data.Data.CustomerReference,
          intervalType: data.Data.IntervalType,
          intervalValue: data.Data.IntervalValue,
          recurringType: data.Data.RecurringType,
          invoiceValue: data.Data.InvoiceValue,
          currencyIso: data.Data.CurrencyIso,
          description: data.Data.Description,
          startDate: data.Data.StartDate,
          endDate: data.Data.EndDate,
          maxRecurringCount: data.Data.MaxRecurringCount,
          isActive: data.Data.IsActive,
          createdDate: data.Data.CreatedDate,
          nextExecutionDate: data.Data.NextExecutionDate,
          executionCount: data.Data.ExecutionCount || 0,
        },
      };
    } catch (error) {
      this.logger.error('Failed to create recurring payment:', error);
      this.handleAxiosError(error, 'CreateRecurringPayment failed');
    }
  }

  /**
   * Update recurring payment
   */
  async updateRecurringPayment(request: UpdateRecurringPaymentRequest): Promise<{
    isSuccess: boolean;
    message: string;
  }> {
    try {
      this.logger.log(`Updating recurring payment: ${request.recurringId}`);

      const payload = {
        RecurringId: request.recurringId,
        IntervalType: request.intervalType,
        IntervalValue: request.intervalValue,
        InvoiceValue: request.invoiceValue,
        Description: request.description,
        IsActive: request.isActive,
        EndDate: request.endDate,
        MaxRecurringCount: request.maxRecurringCount,
      };

      // Use the correct MyFatoorah recurring payment endpoint
      const response = await this.api.post('/v2/UpdateRecurring', this.cleanPayload(payload));
      const data = response.data;

      if (!data.IsSuccess) {
        throw new HttpException(
          `Update recurring payment failed: ${data.Message}`,
          HttpStatus.BAD_REQUEST
        );
      }

      this.logger.log(`Recurring payment updated successfully: ${request.recurringId}`);

      return {
        isSuccess: data.IsSuccess,
        message: data.Message,
      };
    } catch (error) {
      this.logger.error('Failed to update recurring payment:', error);
      this.handleAxiosError(error, 'UpdateRecurringPayment failed');
    }
  }

  /**
   * Cancel recurring payment
   */
  async cancelRecurringPayment(recurringId: string): Promise<{
    isSuccess: boolean;
    message: string;
  }> {
    try {
      this.logger.log(`Cancelling recurring payment: ${recurringId}`);

      const payload = {
        RecurringId: recurringId,
        IsActive: false,
      };

      // Use the correct MyFatoorah recurring payment endpoint
      const response = await this.api.post('/v2/CancelRecurring', payload);
      const data = response.data;

      if (!data.IsSuccess) {
        throw new HttpException(
          `Cancel recurring payment failed: ${data.Message}`,
          HttpStatus.BAD_REQUEST
        );
      }

      this.logger.log(`Recurring payment cancelled successfully: ${recurringId}`);

      return {
        isSuccess: data.IsSuccess,
        message: data.Message,
      };
    } catch (error) {
      this.logger.error('Failed to cancel recurring payment:', error);
      this.handleAxiosError(error, 'CancelRecurringPayment failed');
    }
  }

  /**
   * Get recurring payment details
   */
  async getRecurringPayment(recurringId: string): Promise<RecurringPaymentResponse> {
    try {
      this.logger.log(`Getting recurring payment details: ${recurringId}`);

      const payload = {
        RecurringId: recurringId,
      };

      // Use the correct MyFatoorah recurring payment endpoint
      const response = await this.api.post('/v2/GetRecurringStatus', payload);
      const data = response.data;

      if (!data.IsSuccess) {
        throw new HttpException(
          `Get recurring payment failed: ${data.Message}`,
          HttpStatus.BAD_REQUEST
        );
      }

      return {
        isSuccess: data.IsSuccess,
        message: data.Message,
        data: {
          recurringId: data.Data.RecurringId,
          customerReference: data.Data.CustomerReference,
          intervalType: data.Data.IntervalType,
          intervalValue: data.Data.IntervalValue,
          recurringType: data.Data.RecurringType,
          invoiceValue: data.Data.InvoiceValue,
          currencyIso: data.Data.CurrencyIso,
          description: data.Data.Description,
          startDate: data.Data.StartDate,
          endDate: data.Data.EndDate,
          maxRecurringCount: data.Data.MaxRecurringCount,
          isActive: data.Data.IsActive,
          createdDate: data.Data.CreatedDate,
          nextExecutionDate: data.Data.NextExecutionDate,
          executionCount: data.Data.ExecutionCount || 0,
        },
      };
    } catch (error) {
      this.logger.error('Failed to get recurring payment:', error);
      this.handleAxiosError(error, 'GetRecurringPayment failed');
    }
  }

  /**
   * Get customer recurring payments
   */
  async getCustomerRecurringPayments(customerReference: string): Promise<{
    isSuccess: boolean;
    message: string;
    data: RecurringPaymentResponse['data'][];
  }> {
    try {
      this.logger.log(`Getting customer recurring payments: ${customerReference}`);

      const payload = {
        CustomerReference: customerReference,
      };

      // Use the correct MyFatoorah recurring payment endpoint
      const response = await this.api.post('/v2/GetCustomerRecurring', payload);
      const data = response.data;

      if (!data.IsSuccess) {
        throw new HttpException(
          `Get customer recurring payments failed: ${data.Message}`,
          HttpStatus.BAD_REQUEST
        );
      }

      return {
        isSuccess: data.IsSuccess,
        message: data.Message,
        data: (data.Data || []).map((item: Record<string, unknown>) => ({
          recurringId: String(item.RecurringId || ''),
          customerReference: String(item.CustomerReference || ''),
          intervalType: String(item.IntervalType || ''),
          intervalValue: Number(item.IntervalValue || 0),
          recurringType: String(item.RecurringType || ''),
          invoiceValue: Number(item.InvoiceValue || 0),
          currencyIso: String(item.CurrencyIso || ''),
          description: String(item.Description || ''),
          startDate: String(item.StartDate || ''),
          endDate: String(item.EndDate || ''),
          maxRecurringCount: Number(item.MaxRecurringCount || 0),
          isActive: Boolean(item.IsActive),
          createdDate: String(item.CreatedDate || ''),
          nextExecutionDate: String(item.NextExecutionDate || ''),
          executionCount: Number(item.ExecutionCount || 0),
        })),
      };
    } catch (error) {
      this.logger.error('Failed to get customer recurring payments:', error);
      this.handleAxiosError(error, 'GetCustomerRecurringPayments failed');
    }
  }

  /**
   * Create subscription with MyFatoorah recurring payment
   */
  async createSubscriptionWithRecurringPayment(
    subscriptionId: string,
    token?: string
  ): Promise<{
    success: boolean;
    recurringId?: string;
    nextExecutionDate?: string;
    error?: string;
  }> {
    try {
      const subscription = await this.subscriptionModel
        .findById(subscriptionId)
        .populate('plan_id')
        .exec();

      if (!subscription) {
        throw new Error('Subscription not found');
      }

      const plan = (subscription as unknown as Record<string, unknown>)
        .plan_id as SubscriptionPlanDocument;
      const amount =
        subscription.billing_cycle === BillingCycle.MONTHLY
          ? plan.monthly_price
          : plan.yearly_price;

      // Map billing cycle to MyFatoorah recurring type
      const recurringMapping = this.getBillingCycleMapping(
        subscription.billing_cycle as BillingCycle
      );

      const recurringRequest: CreateRecurringPaymentRequest = {
        customerReference: subscription.vendor_id,
        intervalType: recurringMapping.intervalType,
        intervalValue: recurringMapping.intervalValue,
        recurringType: recurringMapping.recurringType,
        invoiceValue: amount,
        currencyIso: plan.currency,
        description: `${plan.name_en} - ${subscription.billing_cycle} subscription`,
        token: token,
        userDefinedField: `SUB_RECURRING_${subscriptionId}`,
        startDate: subscription.start_date.toISOString(),
      };

      const recurringResult = await this.createRecurringPayment(recurringRequest);

      if (recurringResult.isSuccess) {
        // Update subscription with recurring payment ID
        await this.subscriptionModel.findByIdAndUpdate(subscriptionId, {
          $set: {
            myfatoorah_subscription_id: recurringResult.data.recurringId,
            billing_strategy: 'myfatoorah_recurring',
            metadata: {
              ...subscription.metadata,
              recurringPayment: {
                recurringId: recurringResult.data.recurringId,
                nextExecutionDate: recurringResult.data.nextExecutionDate,
                createdAt: new Date(),
              },
            },
          },
        });

        this.logger.log(
          `Subscription ${subscriptionId} setup with recurring payment: ${recurringResult.data.recurringId}`
        );

        return {
          success: true,
          recurringId: recurringResult.data.recurringId,
          nextExecutionDate: recurringResult.data.nextExecutionDate,
        };
      } else {
        return {
          success: false,
          error: recurringResult.message,
        };
      }
    } catch (error) {
      this.logger.error('Failed to create subscription with recurring payment:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Process recurring payment webhook
   */
  async processRecurringPaymentWebhook(webhookData: Record<string, unknown>): Promise<void> {
    try {
      const data = (webhookData.Data as Record<string, unknown>) || webhookData;
      const recurringId = String(data.RecurringId || '');
      const executionId = String(data.ExecutionId || '');
      const invoiceId = String(data.InvoiceId || '');
      const invoiceStatus = String(data.InvoiceStatus || '');
      const customerReference = String(data.CustomerReference || '');

      if (!recurringId || !customerReference) {
        this.logger.warn('Recurring payment webhook missing required data');
        return;
      }

      // Find subscription by recurring ID
      const subscription = await this.subscriptionModel.findOne({
        vendor_id: customerReference,
        myfatoorah_subscription_id: recurringId,
      });

      if (!subscription) {
        this.logger.warn(`Subscription not found for recurring payment: ${recurringId}`);
        return;
      }

      // Update subscription based on payment status
      await this.updateSubscriptionFromRecurringPayment(subscription, {
        recurringId,
        executionId,
        invoiceId,
        invoiceStatus,
        executionDate: String(data.ExecutionDate || ''),
        nextExecutionDate: String(data.NextExecutionDate || ''),
        paidAmount: Number(data.PaidAmount || 0),
      });

      this.logger.log(`Processed recurring payment webhook for subscription: ${subscription._id}`);
    } catch (error) {
      this.logger.error('Failed to process recurring payment webhook:', error);
      throw error;
    }
  }

  /**
   * Update subscription from recurring payment execution
   */
  private async updateSubscriptionFromRecurringPayment(
    subscription: VendorSubscriptionDocument,
    paymentData: {
      recurringId: string;
      executionId: string;
      invoiceId: string;
      invoiceStatus: string;
      executionDate: string;
      nextExecutionDate?: string;
      paidAmount: number;
    }
  ): Promise<void> {
    try {
      const updateData: Record<string, unknown> = {
        last_payment_attempt: new Date(),
      };

      if (paymentData.invoiceStatus === 'Paid') {
        // Successful payment
        updateData.status = SubscriptionStatus.ACTIVE;
        updateData.failed_payment_count = 0;

        // Update billing period
        const executionDate = new Date(paymentData.executionDate);
        let periodEnd: Date;

        if (subscription.billing_cycle === BillingCycle.MONTHLY) {
          periodEnd = new Date(
            executionDate.getFullYear(),
            executionDate.getMonth() + 1,
            executionDate.getDate()
          );
        } else {
          periodEnd = new Date(
            executionDate.getFullYear() + 1,
            executionDate.getMonth(),
            executionDate.getDate()
          );
        }

        updateData.current_period_start = executionDate;
        updateData.current_period_end = periodEnd;
        updateData.next_billing_date = paymentData.nextExecutionDate
          ? new Date(paymentData.nextExecutionDate)
          : periodEnd;

        // Clear pending payment fields
        updateData.pending_payment_url = null;
        updateData.pending_payment_invoice_id = null;
        updateData.pending_payment_created_at = null;
      } else if (paymentData.invoiceStatus === 'Failed') {
        // Failed payment
        updateData.status = SubscriptionStatus.PAST_DUE;
        updateData.failed_payment_count = (subscription.failed_payment_count || 0) + 1;
      }

      // Update metadata with payment execution info
      updateData.metadata = {
        ...subscription.metadata,
        lastRecurringPayment: {
          executionId: paymentData.executionId,
          invoiceId: paymentData.invoiceId,
          status: paymentData.invoiceStatus,
          paidAmount: paymentData.paidAmount,
          executionDate: paymentData.executionDate,
          nextExecutionDate: paymentData.nextExecutionDate,
        },
      };

      await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
        $set: updateData,
      });

      this.logger.log(
        `Subscription ${subscription._id} updated from recurring payment: ${paymentData.invoiceStatus}`
      );
    } catch (error) {
      this.logger.error('Failed to update subscription from recurring payment:', error);
      throw error;
    }
  }

  /**
   * Get billing cycle mapping for MyFatoorah
   */
  private getBillingCycleMapping(billingCycle: BillingCycle): {
    intervalType: 'Days' | 'Weeks' | 'Months' | 'Years';
    intervalValue: number;
    recurringType: 'Custom' | 'Daily' | 'Weekly' | 'Monthly' | 'Yearly';
  } {
    switch (billingCycle) {
      case BillingCycle.MONTHLY:
        return {
          intervalType: 'Months',
          intervalValue: 1,
          recurringType: 'Monthly',
        };
      case BillingCycle.YEARLY:
        return {
          intervalType: 'Years',
          intervalValue: 1,
          recurringType: 'Yearly',
        };
      default:
        return {
          intervalType: 'Months',
          intervalValue: 1,
          recurringType: 'Monthly',
        };
    }
  }

  private handleAxiosError(error: unknown, message: string): never {
    const errorResponse = (error as Record<string, unknown>)?.response as Record<string, unknown>;
    const errorMsg = errorResponse?.data || (error as Error)?.message || error;
    this.logger.error(message, errorMsg);
    throw new HttpException(
      typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg),
      (errorResponse?.status as number) || HttpStatus.BAD_GATEWAY
    );
  }
}
