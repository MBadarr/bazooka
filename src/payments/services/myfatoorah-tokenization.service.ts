import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import axios, { AxiosInstance } from 'axios';
import {
  VendorSubscription,
  VendorSubscriptionDocument,
  PaymentMethod,
  PaymentMethodDocument,
} from '../../subscriptions/schemas';

export interface TokenizationRequest {
  customerName: string;
  customerEmail: string;
  customerMobile?: string;
  customerReference: string;
  paymentMethodId: number;
  cardNumber?: string;
  expiryMonth?: string;
  expiryYear?: string;
  securityCode?: string;
  saveToken?: boolean;
  bypass3DS?: boolean;
}

export interface TokenizationResponse {
  isSuccess: boolean;
  message: string;
  data: {
    token: string;
    cardInfo: {
      number: string;
      expiryMonth: string;
      expiryYear: string;
      brand: string;
    };
    customerReference: string;
    tokenId: string;
  };
}

export interface DirectPaymentRequest {
  token: string;
  customerReference: string;
  invoiceValue: number;
  currencyIso: string;
  customerName?: string;
  customerEmail?: string;
  customerMobile?: string;
  callBackUrl?: string;
  errorUrl?: string;
  userDefinedField?: string;
  displayCurrencyIso?: string;
}

export interface DirectPaymentResponse {
  isSuccess: boolean;
  message: string;
  data: {
    invoiceId: string;
    invoiceStatus: string;
    invoiceReference: string;
    customerReference: string;
    createdDate: string;
    expiryDate: string;
    invoiceValue: number;
    paidAmount: number;
    dueAmount: number;
    invoiceDisplayValue: string;
    invoiceTransactions: Array<{
      transactionId: string;
      paymentId: string;
      authorizationId: string;
      transactionStatus: string;
      transactionValue: number;
      customerServiceCharge: number;
      dueValue: number;
      paidCurrency: string;
      paidCurrencyValue: number;
      ipAddress: string;
      country: string;
      currency: string;
      error: string;
      cardNumber: string;
      expiryDate: string;
      referenceId: string;
    }>;
  };
}

@Injectable()
export class MyFatoorahTokenizationService {
  private readonly logger = new Logger(MyFatoorahTokenizationService.name);
  private readonly api: AxiosInstance;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly callbackUrl: string;
  private readonly errorUrl: string;

  constructor(
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>,
    @InjectModel(PaymentMethod.name)
    private paymentMethodModel: Model<PaymentMethodDocument>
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
   * Normalize mobile number for MyFatoorah API requirements
   * - Remove country code (+965 or 965)
   * - Keep only digits
   * - Limit to 11 characters max
   */
  private normalizeMobileNumber(mobile: string | undefined): string {
    if (!mobile) return '';

    let normalized = mobile;
    if (normalized.startsWith('+965')) {
      normalized = normalized.substring(4);
    } else if (normalized.startsWith('965')) {
      normalized = normalized.substring(3);
    }

    // Keep only digits and limit to 11 characters
    return normalized.replace(/\D/g, '').substring(0, 11);
  }

  /**
   * Create payment token for recurring payments
   * Uses MyFatoorah's direct payment approach with card details
   */
  async createPaymentToken(request: TokenizationRequest): Promise<TokenizationResponse> {
    try {
      this.logger.log(`Creating payment token for customer: ${request.customerReference}`);

      const normalizedMobile = this.normalizeMobileNumber(request.customerMobile);

      // First, get available payment methods to validate the payment method ID
      const initiateResponse = await this.api.post('/v2/InitiatePayment', {
        InvoiceAmount: 0.001,
        CurrencyIso: 'KWD',
      });

      if (!initiateResponse.data.IsSuccess) {
        throw new HttpException(
          `Failed to initiate payment: ${initiateResponse.data.Message}`,
          HttpStatus.BAD_REQUEST
        );
      }

      // Find the payment method that supports direct payment
      const paymentMethods = initiateResponse.data.Data.PaymentMethods;
      const directPaymentMethod = paymentMethods.find(
        (pm: Record<string, unknown>) => pm.IsDirectPayment === true
      );

      if (!directPaymentMethod) {
        throw new HttpException(
          'No direct payment method available for tokenization',
          HttpStatus.BAD_REQUEST
        );
      }

      // Use ExecutePayment with direct payment method for tokenization
      const payload = {
        PaymentMethodId: directPaymentMethod.PaymentMethodId,
        CustomerName: request.customerName,
        CustomerEmail: request.customerEmail,
        CustomerMobile: normalizedMobile,
        MobileCountryCode: '+965',
        CustomerReference: request.customerReference,
        InvoiceValue: 0.001, // Minimal amount for tokenization
        DisplayCurrencyIso: 'KWD',
        CallBackUrl: this.callbackUrl,
        ErrorUrl: this.errorUrl,
        UserDefinedField: 'TOKENIZATION_REQUEST',
        NotificationOption: 'LNK',
        Language: 'en',
        // Direct payment card details
        CardNumber: request.cardNumber,
        ExpiryMonth: request.expiryMonth,
        ExpiryYear: request.expiryYear,
        SecurityCode: request.securityCode,
        SaveToken: request.saveToken !== false,
        Bypass3DS: request.bypass3DS || false,
      };

      const response = await this.api.post('/v2/ExecutePayment', payload);
      const data = response.data;

      if (!data.IsSuccess) {
        throw new HttpException(`Tokenization failed: ${data.Message}`, HttpStatus.BAD_REQUEST);
      }

      const paymentData = data.Data;

      // Log the response for debugging
      this.logger.debug(`ExecutePayment response: ${JSON.stringify(paymentData)}`);

      // Check if payment was successful and token was created
      if (paymentData.InvoiceStatus === 'Paid' && paymentData.InvoiceTransactions?.length > 0) {
        const transaction = paymentData.InvoiceTransactions[0];

        this.logger.log(`Payment token created successfully for ${request.customerReference}`);

        return {
          isSuccess: data.IsSuccess,
          message: data.Message,
          data: {
            token: transaction.Token || transaction.PaymentId,
            cardInfo: {
              number: transaction.CardNumber || request.cardNumber?.slice(-4) || '****',
              expiryMonth: request.expiryMonth || '',
              expiryYear: request.expiryYear || '',
              brand: transaction.PaymentGateway || 'Unknown',
            },
            customerReference: request.customerReference,
            tokenId: transaction.PaymentId || transaction.TransactionId,
          },
        };
      } else {
        // Payment is pending or failed
        throw new HttpException(
          `Tokenization payment status: ${paymentData.InvoiceStatus}. Please complete the payment to create token.`,
          HttpStatus.BAD_REQUEST
        );
      }
    } catch (error) {
      this.logger.error('Failed to create payment token:', error);
      this.handleAxiosError(error, 'CreateToken failed');
    }
  }

  /**
   * Create recurring payment using MyFatoorah's recurring payment API
   */
  async createRecurringPayment(params: {
    customerReference: string;
    invoiceValue: number;
    currencyIso: string;
    intervalDays: number;
    iterationCount?: number;
    customerName?: string;
    customerEmail?: string;
    customerMobile?: string;
    userDefinedField?: string;
  }): Promise<{
    isSuccess: boolean;
    message: string;
    data: {
      recurringId: string;
      nextDueDate: string;
      status: string;
    };
  }> {
    try {
      this.logger.log(`Creating recurring payment for customer: ${params.customerReference}`);

      const normalizedMobile = this.normalizeMobileNumber(params.customerMobile);

      const payload = {
        CustomerReference: params.customerReference,
        InvoiceValue: params.invoiceValue,
        DisplayCurrencyIso: params.currencyIso,
        IntervalDays: params.intervalDays,
        IterationCount: params.iterationCount || 0, // 0 means infinite
        CustomerName: params.customerName,
        CustomerEmail: params.customerEmail,
        CustomerMobile: normalizedMobile,
        MobileCountryCode: '+965',
        UserDefinedField: params.userDefinedField,
        NotificationOption: 'LNK',
        Language: 'en',
      };

      const response = await this.api.post('/v2/CreateRecurring', payload);
      const data = response.data;

      if (!data.IsSuccess) {
        throw new HttpException(
          `Recurring payment creation failed: ${data.Message}`,
          HttpStatus.BAD_REQUEST
        );
      }

      this.logger.log(`Recurring payment created successfully: ${data.Data.RecurringId}`);

      return {
        isSuccess: data.IsSuccess,
        message: data.Message,
        data: {
          recurringId: data.Data.RecurringId,
          nextDueDate: data.Data.NextDueDate,
          status: data.Data.Status,
        },
      };
    } catch (error) {
      this.logger.error('Failed to create recurring payment:', error);
      this.handleAxiosError(error, 'CreateRecurring failed');
    }
  }

  /**
   * Execute direct payment using token
   */
  async executeDirectPayment(request: DirectPaymentRequest): Promise<DirectPaymentResponse> {
    try {
      this.logger.log(`Executing direct payment for customer: ${request.customerReference}`);

      const normalizedMobile = this.normalizeMobileNumber(request.customerMobile);

      const payload = {
        Token: request.token,
        CustomerReference: request.customerReference,
        InvoiceValue: request.invoiceValue,
        CurrencyIso: request.currencyIso,
        CustomerName: request.customerName,
        CustomerEmail: request.customerEmail,
        CustomerMobile: normalizedMobile,
        MobileCountryCode: '+965',
        CallBackUrl: request.callBackUrl || this.callbackUrl,
        ErrorUrl: request.errorUrl || this.errorUrl,
        UserDefinedField: request.userDefinedField,
        DisplayCurrencyIso: request.displayCurrencyIso || request.currencyIso,
        NotificationOption: 'LNK',
        Language: 'en',
      };

      const response = await this.api.post('/v2/ExecuteDirectPayment', payload);
      const data = response.data;

      if (!data.IsSuccess) {
        throw new HttpException(`Direct payment failed: ${data.Message}`, HttpStatus.BAD_REQUEST);
      }

      this.logger.log(`Direct payment executed successfully: ${data.Data.InvoiceId}`);

      return {
        isSuccess: data.IsSuccess,
        message: data.Message,
        data: {
          invoiceId: data.Data.InvoiceId,
          invoiceStatus: data.Data.InvoiceStatus,
          invoiceReference: data.Data.InvoiceReference,
          customerReference: data.Data.CustomerReference,
          createdDate: data.Data.CreatedDate,
          expiryDate: data.Data.ExpiryDate,
          invoiceValue: data.Data.InvoiceValue,
          paidAmount: data.Data.PaidAmount,
          dueAmount: data.Data.DueAmount,
          invoiceDisplayValue: data.Data.InvoiceDisplayValue,
          invoiceTransactions: data.Data.InvoiceTransactions || [],
        },
      };
    } catch (error) {
      this.logger.error('Failed to execute direct payment:', error);
      this.handleAxiosError(error, 'ExecuteDirectPayment failed');
    }
  }

  /**
   * Alternative approach: Create token through payment completion
   * This method should be called after a successful payment to extract the token
   */
  async extractTokenFromPayment(invoiceId: string): Promise<TokenizationResponse> {
    try {
      this.logger.log(`Extracting token from payment: ${invoiceId}`);

      // Get payment status to extract token information
      const response = await this.api.post('/v2/GetPaymentStatus', {
        Key: invoiceId,
        KeyType: 'InvoiceId',
      });

      const data = response.data;

      if (!data.IsSuccess) {
        throw new HttpException(
          `Failed to get payment status: ${data.Message}`,
          HttpStatus.BAD_REQUEST
        );
      }

      const paymentData = data.Data;

      if (paymentData.InvoiceStatus === 'Paid' && paymentData.InvoiceTransactions?.length > 0) {
        const transaction = paymentData.InvoiceTransactions[0];

        if (transaction.Token) {
          return {
            isSuccess: true,
            message: 'Token extracted successfully',
            data: {
              token: transaction.Token,
              cardInfo: {
                number: transaction.CardNumber || '****',
                expiryMonth: transaction.ExpiryDate?.substring(0, 2) || '',
                expiryYear: transaction.ExpiryDate?.substring(2) || '',
                brand: transaction.PaymentGateway || 'Unknown',
              },
              customerReference: paymentData.CustomerReference,
              tokenId: transaction.PaymentId,
            },
          };
        }
      }

      throw new HttpException('No token found in payment transaction', HttpStatus.NOT_FOUND);
    } catch (error) {
      this.logger.error('Failed to extract token from payment:', error);
      this.handleAxiosError(error, 'ExtractToken failed');
    }
  }

  /**
   * Get customer tokens
   */
  async getCustomerTokens(customerReference: string): Promise<{
    isSuccess: boolean;
    message: string;
    data: Array<{
      tokenId: string;
      token: string;
      cardInfo: {
        number: string;
        expiryMonth: string;
        expiryYear: string;
        brand: string;
      };
      createdDate: string;
      isActive: boolean;
    }>;
  }> {
    try {
      this.logger.log(`Getting tokens for customer: ${customerReference}`);

      const payload = {
        CustomerReference: customerReference,
      };

      const response = await this.api.post('/v2/GetCustomerTokens', payload);
      const data = response.data;

      if (!data.IsSuccess) {
        throw new HttpException(`Get tokens failed: ${data.Message}`, HttpStatus.BAD_REQUEST);
      }

      return {
        isSuccess: data.IsSuccess,
        message: data.Message,
        data: data.Data.map((token: Record<string, unknown>) => {
          const cardInfo = token.CardInfo as Record<string, unknown>;
          return {
            tokenId: String(token.TokenId || ''),
            token: String(token.Token || ''),
            cardInfo: {
              number: String(cardInfo?.Number || ''),
              expiryMonth: String(cardInfo?.ExpiryMonth || ''),
              expiryYear: String(cardInfo?.ExpiryYear || ''),
              brand: String(cardInfo?.Brand || ''),
            },
            createdDate: String(token.CreatedDate || ''),
            isActive: Boolean(token.IsActive),
          };
        }),
      };
    } catch (error) {
      this.logger.error('Failed to get customer tokens:', error);
      this.handleAxiosError(error, 'GetCustomerTokens failed');
    }
  }

  /**
   * Get recurring payment status
   */
  async getRecurringPaymentStatus(recurringId: string): Promise<{
    isSuccess: boolean;
    message: string;
    data: {
      recurringId: string;
      status: string;
      nextDueDate: string;
      lastExecutionDate?: string;
      totalExecutions: number;
      successfulExecutions: number;
      failedExecutions: number;
    };
  }> {
    try {
      this.logger.log(`Getting recurring payment status: ${recurringId}`);

      const payload = {
        RecurringId: recurringId,
      };

      const response = await this.api.post('/v2/GetRecurringStatus', payload);
      const data = response.data;

      if (!data.IsSuccess) {
        throw new HttpException(
          `Get recurring status failed: ${data.Message}`,
          HttpStatus.BAD_REQUEST
        );
      }

      return {
        isSuccess: data.IsSuccess,
        message: data.Message,
        data: {
          recurringId: data.Data.RecurringId,
          status: data.Data.Status,
          nextDueDate: data.Data.NextDueDate,
          lastExecutionDate: data.Data.LastExecutionDate,
          totalExecutions: data.Data.TotalExecutions || 0,
          successfulExecutions: data.Data.SuccessfulExecutions || 0,
          failedExecutions: data.Data.FailedExecutions || 0,
        },
      };
    } catch (error) {
      this.logger.error('Failed to get recurring payment status:', error);
      this.handleAxiosError(error, 'GetRecurringStatus failed');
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
      };

      const response = await this.api.post('/v2/CancelRecurring', payload);
      const data = response.data;

      if (!data.IsSuccess) {
        throw new HttpException(`Cancel recurring failed: ${data.Message}`, HttpStatus.BAD_REQUEST);
      }

      this.logger.log(`Recurring payment cancelled successfully: ${recurringId}`);

      return {
        isSuccess: data.IsSuccess,
        message: data.Message,
      };
    } catch (error) {
      this.logger.error('Failed to cancel recurring payment:', error);
      this.handleAxiosError(error, 'CancelRecurring failed');
    }
  }

  /**
   * Delete customer token
   */
  async deleteCustomerToken(tokenId: string): Promise<{
    isSuccess: boolean;
    message: string;
  }> {
    try {
      this.logger.log(`Deleting token: ${tokenId}`);

      const payload = {
        TokenId: tokenId,
      };

      const response = await this.api.post('/v2/DeleteToken', payload);
      const data = response.data;

      if (!data.IsSuccess) {
        throw new HttpException(`Delete token failed: ${data.Message}`, HttpStatus.BAD_REQUEST);
      }

      this.logger.log(`Token deleted successfully: ${tokenId}`);

      return {
        isSuccess: data.IsSuccess,
        message: data.Message,
      };
    } catch (error) {
      this.logger.error('Failed to delete token:', error);
      this.handleAxiosError(error, 'DeleteToken failed');
    }
  }

  /**
   * Store payment token in database
   */
  async storePaymentToken(
    vendorId: string,
    tokenData: TokenizationResponse['data'],
    paymentMethodType: string
  ): Promise<PaymentMethodDocument> {
    try {
      const paymentMethod = await this.paymentMethodModel.create({
        vendor_id: vendorId,
        type: paymentMethodType,
        myfatoorah_payment_method_id: '0', // Token-based payment
        myfatoorah_token: tokenData.token,
        myfatoorah_token_id: tokenData.tokenId,
        card_details: {
          last_four: tokenData.cardInfo.number.slice(-4),
          brand: tokenData.cardInfo.brand.toLowerCase(),
          exp_month: parseInt(tokenData.cardInfo.expiryMonth),
          exp_year: parseInt(tokenData.cardInfo.expiryYear),
        },
        is_default: false,
        is_active: true,
        created_by: vendorId,
        metadata: {
          tokenCreatedAt: new Date(),
          customerReference: tokenData.customerReference,
        },
      });

      this.logger.log(`Payment token stored for vendor: ${vendorId}`);
      return paymentMethod;
    } catch (error) {
      this.logger.error('Failed to store payment token:', error);
      throw error;
    }
  }

  /**
   * Setup recurring payment for subscription
   */
  async setupRecurringSubscriptionPayment(
    subscriptionId: string,
    amount: number,
    intervalDays: number,
    currency: string = 'KWD'
  ): Promise<{
    success: boolean;
    recurringId?: string;
    nextDueDate?: string;
    status?: string;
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

      // Create recurring payment
      const recurringResult = await this.createRecurringPayment({
        customerReference: subscription.vendor_id,
        invoiceValue: amount,
        currencyIso: currency,
        intervalDays: intervalDays,
        iterationCount: 0, // Infinite recurring
        userDefinedField: `SUB_RECURRING_${subscriptionId}`,
      });

      if (recurringResult.isSuccess) {
        // Update subscription with recurring payment ID
        await this.subscriptionModel.findByIdAndUpdate(subscriptionId, {
          $set: {
            myfatoorah_recurring_id: recurringResult.data.recurringId,
            billing_strategy: 'recurring',
            metadata: {
              ...subscription.metadata,
              recurringPayment: {
                recurringId: recurringResult.data.recurringId,
                nextDueDate: recurringResult.data.nextDueDate,
                status: recurringResult.data.status,
                setupAt: new Date(),
              },
            },
          },
        });

        return {
          success: true,
          recurringId: recurringResult.data.recurringId,
          nextDueDate: recurringResult.data.nextDueDate,
          status: recurringResult.data.status,
        };
      } else {
        return {
          success: false,
          error: recurringResult.message,
        };
      }
    } catch (error) {
      this.logger.error('Failed to setup recurring subscription payment:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Process subscription payment using stored token (fallback method)
   */
  async processSubscriptionPaymentWithToken(
    subscriptionId: string,
    amount: number,
    currency: string = 'KWD'
  ): Promise<{
    success: boolean;
    invoiceId?: string;
    paymentId?: string;
    status?: string;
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

      // Get vendor's stored token
      const paymentMethod = await this.paymentMethodModel
        .findOne({
          vendor_id: subscription.vendor_id,
          myfatoorah_token: { $exists: true, $ne: null },
          is_active: true,
        })
        .exec();

      if (!paymentMethod || !paymentMethod.myfatoorah_token) {
        throw new Error('No stored payment token found for vendor');
      }

      // Execute direct payment using token
      const paymentResult = await this.executeDirectPayment({
        token: paymentMethod.myfatoorah_token,
        customerReference: subscription.vendor_id,
        invoiceValue: amount,
        currencyIso: currency,
        userDefinedField: `SUB_TOKEN_${subscriptionId}`,
      });

      if (paymentResult.isSuccess && paymentResult.data.invoiceStatus === 'Paid') {
        // Update subscription on successful payment
        await this.updateSubscriptionOnSuccess(subscription, paymentResult.data);

        return {
          success: true,
          invoiceId: paymentResult.data.invoiceId,
          paymentId: paymentResult.data.invoiceTransactions[0]?.paymentId,
          status: paymentResult.data.invoiceStatus,
        };
      } else {
        return {
          success: false,
          error: paymentResult.message,
          status: paymentResult.data?.invoiceStatus,
        };
      }
    } catch (error) {
      this.logger.error('Failed to process subscription payment with token:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Update subscription on successful payment
   */
  private async updateSubscriptionOnSuccess(
    subscription: VendorSubscriptionDocument,
    paymentData: DirectPaymentResponse['data']
  ): Promise<void> {
    try {
      const now = new Date();
      let periodEnd: Date;

      // Calculate next billing period
      if (subscription.billing_cycle === 'monthly') {
        periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
      } else {
        periodEnd = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
      }

      const updateData = {
        status: 'active',
        current_period_start: now,
        current_period_end: periodEnd,
        next_billing_date: periodEnd,
        last_payment_attempt: now,
        failed_payment_count: 0,
        // Clear pending payment fields
        pending_payment_url: null,
        pending_payment_invoice_id: null,
        pending_payment_created_at: null,
        // Store payment reference
        myfatoorah_subscription_id: paymentData.invoiceId,
        metadata: {
          ...subscription.metadata,
          lastTokenPayment: {
            invoiceId: paymentData.invoiceId,
            paymentId: paymentData.invoiceTransactions[0]?.paymentId,
            paidAmount: paymentData.paidAmount,
            paidAt: now,
          },
        },
      };

      await this.subscriptionModel.findByIdAndUpdate(subscription._id, {
        $set: updateData,
      });

      this.logger.log(`Subscription ${subscription._id} updated after successful token payment`);
    } catch (error) {
      this.logger.error('Failed to update subscription after successful payment:', error);
      throw error;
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
