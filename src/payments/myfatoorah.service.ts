import { HttpException, HttpStatus, Injectable, Logger, Optional } from '@nestjs/common';
import axios, { AxiosInstance } from 'axios';
import * as crypto from 'crypto';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  Payment,
  PaymentAttempt,
  PaymentAttemptStatus,
  PaymentDocument,
  PaymentEventSource,
  PaymentEventType,
  PaymentStatus,
  PaymentStatusChange,
  PaymentStatusHistory,
  PaymentStatusHistoryDocument,
  WebhookEvent,
  WebhookEventDocument,
} from './schemas';
import { Order, OrderDocument, OrderStatus } from '../orders/schemas';
import { VendorSubscription, VendorSubscriptionDocument } from '../subscriptions/schemas';
import { CircuitBreaker, CircuitBreakerConfig } from './utils/circuit-breaker.util';
import { PAYMENT_RETRY_CONFIG, RECONCILIATION_RETRY_CONFIG, RetryUtil } from './utils/retry.util';
import { PaymentModeDetector, PaymentModeResult } from './utils/payment-mode-detector.util';
import { InventoryService } from '../inventory';
import { User, UserDocument } from '../users/schemas/user.schema';

@Injectable()
export class MyFatoorahService {
  private readonly logger = new Logger(MyFatoorahService.name);
  private readonly api: AxiosInstance;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly callbackUrl: string;
  private readonly errorUrl: string;
  private readonly circuitBreaker: CircuitBreaker;
  private readonly retryUtil: RetryUtil;
  private readonly reconciliationRetryUtil: RetryUtil;

  constructor(
    @InjectModel(Payment.name) private paymentModel: Model<PaymentDocument>,
    @InjectModel(WebhookEvent.name) private webhookModel: Model<WebhookEventDocument>,
    @InjectModel(PaymentStatusHistory.name)
    private paymentHistoryModel: Model<PaymentStatusHistoryDocument>,
    @InjectModel(Order.name) private orderModel: Model<OrderDocument>,
    @InjectModel(VendorSubscription.name)
    private vendorSubscriptionModel: Model<VendorSubscriptionDocument>,
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    @Optional() private readonly inventoryService?: InventoryService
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

    const createdApi = axios.create({
      baseURL: this.baseUrl,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 15000,
    }) as any;

    // Ensure api is mockable in tests even if axios is auto-mocked without a return value
    if (
      !createdApi ||
      typeof createdApi.post !== 'function' ||
      typeof createdApi.get !== 'function'
    ) {
      // Create minimal mockable functions compatible with jest-like APIs
      const makeMockableFn = () => {
        const fn: any = (..._args: any[]) => {
          if (typeof fn._impl === 'function') return fn._impl(..._args);
          if (fn._resolvedSet) return Promise.resolve(fn._resolvedValue);
          if (fn._rejectedSet) return Promise.reject(fn._rejectedValue);
          return Promise.reject(new Error('API method not mocked'));
        };
        fn.mockImplementation = (impl: any) => {
          fn._impl = impl;
          return fn;
        };
        fn.mockResolvedValue = (val: any) => {
          fn._resolvedSet = true;
          fn._resolvedValue = val;
          fn._rejectedSet = false;
          return fn;
        };
        fn.mockRejectedValue = (err: any) => {
          fn._rejectedSet = true;
          fn._rejectedValue = err;
          fn._resolvedSet = false;
          return fn;
        };
        return fn;
      };
      this.api = {
        post: makeMockableFn(),
        get: makeMockableFn(),
      } as any;
    } else {
      this.api = createdApi as any;
    }

    // Initialize circuit breaker for MyFatoorah API calls
    const circuitBreakerConfig: CircuitBreakerConfig = {
      failureThreshold: parseInt(process.env.PAYMENT_CIRCUIT_BREAKER_THRESHOLD || '5'),
      recoveryTimeout: parseInt(process.env.PAYMENT_CIRCUIT_BREAKER_TIMEOUT || '60000'), // 1 minute
      monitoringWindow: parseInt(process.env.PAYMENT_CIRCUIT_BREAKER_WINDOW || '300000'), // 5 minutes
    };
    this.circuitBreaker = new CircuitBreaker(circuitBreakerConfig, 'MyFatoorah');

    // Initialize retry utilities
    this.retryUtil = new RetryUtil(PAYMENT_RETRY_CONFIG);
    this.reconciliationRetryUtil = new RetryUtil(RECONCILIATION_RETRY_CONFIG);
  }

  // InitiatePayment - list enabled payment methods and fees
  async initiatePayment(invoiceAmount: number, currency: string = 'KWD'): Promise<any> {
    try {
      const res = await this.api.post('/v2/InitiatePayment', {
        InvoiceAmount: invoiceAmount,
        CurrencyIso: currency,
      });
      return res.data;
    } catch (e: any) {
      this.handleAxiosError(e, 'InitiatePayment failed');
    }
  }

  // Create payment from order with enhanced multi-vendor support
  async createPaymentFromOrder(
    orderId: string,
    options?: {
      paymentMethodId?: number;
      enableMultipleVendors?: boolean;
      reservationId?: string;
      metadata?: Record<string, any>;
    }
  ): Promise<{
    redirectUrl: string;
    invoiceId: string;
    paymentId?: string;
    payment: PaymentDocument;
    paymentMode: PaymentModeResult;
  }> {
    const order = await this.orderModel.findById(orderId);
    if (!order) {
      throw new HttpException('Order not found', HttpStatus.NOT_FOUND);
    }

    // Check if order already has a successful payment
    const existingPayment = await this.paymentModel.findOne({
      orderId: new Types.ObjectId(orderId),
      status: { $in: [PaymentStatus.SUCCESS, PaymentStatus.AUTHORIZED] },
    });

    if (existingPayment) {
      throw new HttpException('Order already has a successful payment', HttpStatus.CONFLICT);
    }

    // Detect payment mode using the new utility
    const paymentMode = PaymentModeDetector.detectPaymentMode(
      order,
      options?.enableMultipleVendors || false
    );

    this.logger.log(`Payment mode detection for order ${orderId}: ${paymentMode.reason}`);

    // Prepare suppliers for multi-vendor payment if needed
    let suppliers: Array<{ supplierCode: string; amount: number; percentage?: number }> = [];
    if (paymentMode.shouldUseMultiVendorProcessing) {
      const vendorAllocations = PaymentModeDetector.calculateVendorAllocations(order);

      // Validate allocations
      const validation = PaymentModeDetector.validateVendorAllocations(
        vendorAllocations,
        order.totals.totalPayableCents
      );

      if (!validation.isValid) {
        this.logger.warn(
          `Vendor allocation validation failed for order ${orderId}: ${validation.errors.join(
            ', '
          )}`
        );
        // Adjust allocations to fix rounding issues
        const adjustedAllocations = PaymentModeDetector.adjustVendorAllocations(
          vendorAllocations,
          order.totals.totalPayableCents
        );

        suppliers = adjustedAllocations.map((allocation) => ({
          supplierCode: allocation.supplierCode,
          amount: allocation.amountCents / 100, // Convert to currency units
          percentage: allocation.percentage,
          vendorId: allocation.vendorId,
          vendorName: allocation.vendorName,
        }));
      } else {
        suppliers = vendorAllocations.map((allocation) => ({
          supplierCode: allocation.supplierCode,
          amount: allocation.amountCents / 100, // Convert to currency units
          percentage: allocation.percentage,
          vendorId: allocation.vendorId,
          vendorName: allocation.vendorName,
        }));
      }

      this.logger.log(
        `Multi-vendor payment setup for order ${orderId}: ${
          suppliers.length
        } suppliers, total: ${suppliers.reduce((sum, s) => sum + s.amount, 0)}`
      );
    }

    const result = await this.executePayment({
      amount: order.totals.totalPayableCents / 100, // Convert to currency units
      currency: order.currency,
      paymentMethodId: options?.paymentMethodId,
      customerName:
        order.billingAddress?.fullName || (order as any)?.metadata?.customerName || 'Customer',
      customerEmail:
        (order as any)?.userEmail ||
        (order as any)?.email ||
        (order as any)?.customerEmail ||
        (order as any)?.metadata?.email ||
        undefined,
      customerMobile:
        (order as any)?.shipping?.address?.phoneNumber ||
        (order as any)?.metadata?.phone ||
        (order as any)?.metadata?.mobile ||
        undefined,
      orderId: orderId,
      customerId: order.userId.toString(),
      metadata: {
        orderNumber: order.orderNumber,
        itemCount: order.items.length,
        vendorCount: paymentMode.vendorCount,
        paymentMode: paymentMode.shouldUseMultiVendorProcessing ? 'multi-vendor' : 'simple',
        reservationId: options?.reservationId,
        ...options?.metadata,
      },
      enableMultipleVendors: paymentMode.shouldUseMultiVendorProcessing,
      suppliers: paymentMode.shouldUseMultiVendorProcessing ? suppliers : undefined,
    });

    return {
      ...result,
      paymentMode,
    };
  }

  // Update order status based on payment status
  async updateOrderStatusFromPayment(
    paymentId: Types.ObjectId,
    newPaymentStatus: PaymentStatus,
    triggeredBy: string = 'system'
  ): Promise<{
    type: 'order' | 'subscription' | 'none';
    entityId?: Types.ObjectId;
    updated: boolean;
    previousStatus?: string;
    newStatus?: string;
  }> {
    const payment = await this.paymentModel.findById(paymentId);
    if (!payment) {
      this.logger.warn(`Payment ${paymentId} not found for order status update`);
      return { type: 'none', updated: false };
    }

    const order = await this.orderModel.findById(payment.orderId);
    if (!order) {
      // Check if this payment is for a vendor subscription
      const vendorSubscription = await this.vendorSubscriptionModel.findOne({
        $or: [
          { myfatoorah_subscription_id: payment.invoiceId },
          { pending_payment_invoice_id: payment.invoiceId },
        ],
      });

      if (vendorSubscription) {
        const previousStatus = vendorSubscription.status;
        let updated = false;
        let newStatus = previousStatus;

        // Update vendor subscription status based on payment status
        if (newPaymentStatus === PaymentStatus.SUCCESS) {
          await this.vendorSubscriptionModel.findByIdAndUpdate(
            vendorSubscription._id as Types.ObjectId,
            {
              $set: {
                status: 'active',
                failed_payment_count: 0,
                grace_period_end: null,
                last_payment_attempt: new Date(),
              },
            }
          );

          newStatus = 'active';
          updated = true;

          this.logger.log(
            `Updated vendor subscription ${vendorSubscription._id} status to active due to successful payment ${payment._id}`
          );
        } else if ([PaymentStatus.FAILED, PaymentStatus.CANCELLED].includes(newPaymentStatus)) {
          // Handle failed subscription payments
          await this.vendorSubscriptionModel.findByIdAndUpdate(
            vendorSubscription._id as Types.ObjectId,
            {
              $inc: { failed_payment_count: 1 },
              $set: {
                last_payment_attempt: new Date(),
                status: 'past_due',
              },
            }
          );

          newStatus = 'past_due';
          updated = true;

          this.logger.log(
            `Updated vendor subscription ${vendorSubscription._id} status to past_due due to failed payment ${payment._id}`
          );
        }

        return {
          type: 'subscription',
          entityId: vendorSubscription._id as Types.ObjectId,
          updated,
          previousStatus,
          newStatus,
        };
      }

      this.logger.warn(`Order ${payment.orderId} not found for status update`);
      return { type: 'none', updated: false };
    }

    let newOrderStatus: OrderStatus | null = null;
    const now = new Date();
    const previousOrderStatus = order.orderStatus;

    // Map payment status to order status
    switch (newPaymentStatus) {
      case PaymentStatus.SUCCESS:
        if (
          order.orderStatus === OrderStatus.CREATED ||
          order.orderStatus === OrderStatus.CONFIRMED
        ) {
          // On successful payment, move order to CONFIRMED in the new lifecycle
          newOrderStatus = OrderStatus.CONFIRMED;
        }
        break;
      case PaymentStatus.FAILED:
        if (
          order.orderStatus === OrderStatus.CREATED ||
          order.orderStatus === OrderStatus.CONFIRMED
        ) {
          newOrderStatus = OrderStatus.FAILED;
        }
        break;
      case PaymentStatus.CANCELLED:
        if ([OrderStatus.CREATED, OrderStatus.CONFIRMED].includes(order.orderStatus)) {
          newOrderStatus = OrderStatus.CANCELLED;
        }
        break;
      case PaymentStatus.REFUNDED:
        if (
          [
            OrderStatus.CONFIRMED,
            OrderStatus.PACKING,
            OrderStatus.PICKING,
            OrderStatus.SHIPPING,
            OrderStatus.DELIVERING,
            OrderStatus.DELIVERED,
            OrderStatus.COMPLETED,
          ].includes(order.orderStatus)
        ) {
          newOrderStatus = OrderStatus.REFUNDED;
        }
        break;
      case PaymentStatus.PARTIALLY_REFUNDED:
        if (
          [
            OrderStatus.CONFIRMED,
            OrderStatus.PACKING,
            OrderStatus.PICKING,
            OrderStatus.SHIPPING,
            OrderStatus.DELIVERING,
            OrderStatus.DELIVERED,
            OrderStatus.COMPLETED,
          ].includes(order.orderStatus)
        ) {
          // Map partially refunded to REFUNDED at order level (no dedicated partial status)
          newOrderStatus = OrderStatus.REFUNDED;
        }
        break;
    }

    if (newOrderStatus && newOrderStatus !== order.orderStatus) {
      const updateData: any = { orderStatus: newOrderStatus };

      // Set appropriate timestamp
      switch (newOrderStatus) {
        case OrderStatus.CONFIRMED:
          updateData.paidAt = now;
          break;
        case OrderStatus.CANCELLED:
          updateData.cancelledAt = now;
          break;
        case OrderStatus.FAILED:
          // No specific timestamp for failed orders
          break;
      }

      await this.orderModel.findByIdAndUpdate(payment.orderId, { $set: updateData });

      this.logger.log(
        `Updated order ${payment.orderId} status from ${order.orderStatus} to ${newOrderStatus} due to payment ${newPaymentStatus}`
      );

      return {
        type: 'order',
        entityId: payment.orderId,
        updated: true,
        previousStatus: previousOrderStatus,
        newStatus: newOrderStatus,
      };
    }

    return {
      type: 'order',
      entityId: payment.orderId,
      updated: false,
      previousStatus: previousOrderStatus,
      newStatus: previousOrderStatus,
    };
  }

  // Sync payment status with order and create history record
  async syncPaymentStatus(
    paymentId: Types.ObjectId,
    newStatus: PaymentStatus,
    eventSource: PaymentEventSource,
    eventData?: Record<string, any>
  ): Promise<void> {
    const payment = await this.paymentModel.findById(paymentId);
    if (!payment) {
      throw new HttpException('Payment not found', HttpStatus.NOT_FOUND);
    }

    const previousStatus = payment.status;

    if (previousStatus === newStatus) {
      this.logger.debug(`Payment ${paymentId} status unchanged: ${newStatus}`);
      return;
    }

    const now = new Date();
    const statusChange: PaymentStatusChange = {
      status: newStatus,
      timestamp: now,
      reason: eventData?.reason || `Status changed from ${previousStatus} to ${newStatus}`,
      triggeredBy: eventData?.triggeredBy || 'system',
      metadata: eventData || {},
    };

    // Update payment status and add to history
    const updateData: any = {
      status: newStatus,
      $push: { statusHistory: statusChange },
    };

    // Set appropriate timestamps
    switch (newStatus) {
      case PaymentStatus.AUTHORIZED:
        updateData.authorizedAt = now;
        break;
      case PaymentStatus.SUCCESS:
        updateData.paidAt = now;
        break;
      case PaymentStatus.FAILED:
        updateData.failedAt = now;
        break;
      case PaymentStatus.CANCELLED:
        updateData.cancelledAt = now;
        break;
      case PaymentStatus.REFUNDED:
      case PaymentStatus.PARTIALLY_REFUNDED:
        updateData.refundedAt = now;
        break;
    }

    await this.paymentModel.findByIdAndUpdate(paymentId, updateData);

    // Update order or subscription status based on payment status
    const updateResult = await this.updateOrderStatusFromPayment(
      paymentId,
      newStatus,
      statusChange.triggeredBy || 'system'
    );

    // Determine the orderId for payment history based on what was updated
    let historyOrderId: Types.ObjectId | undefined;

    if (updateResult.type === 'order' && payment.orderId) {
      historyOrderId = payment.orderId;
    } else if (updateResult.type === 'subscription' && updateResult.entityId) {
      historyOrderId = updateResult.entityId; // Use subscription ID as orderId for history
    } else if (payment.orderId) {
      historyOrderId = payment.orderId; // Fallback to payment's orderId
    }

    // Create payment status history record
    await this.paymentHistoryModel.create({
      paymentId,
      orderId: historyOrderId,
      customerId: payment.customerId,
      eventType: PaymentEventType.STATUS_CHANGE,
      eventSource,
      previousStatus,
      newStatus,
      amountCents: payment.amountCents,
      currency: payment.currency,
      reason: statusChange.reason,
      triggeredBy: statusChange.triggeredBy,
      eventTimestamp: now,
      isSuccessful: true,
      eventData,
      metadata: {
        ...eventData,
        entityType: updateResult.type,
        entityUpdated: updateResult.updated,
        entityPreviousStatus: updateResult.previousStatus,
        entityNewStatus: updateResult.newStatus,
      },
    });

    // Handle inventory reservations for order payments only
    if (updateResult.type === 'order') {
      try {
        const freshPayment = await this.paymentModel.findById(paymentId).lean();
        const reservationId = freshPayment?.reservationId;
        if (reservationId) {
          if (newStatus === PaymentStatus.SUCCESS || newStatus === PaymentStatus.AUTHORIZED) {
            await this.inventoryService?.confirmReservation(
              String(reservationId),
              freshPayment?.orderId?.toString?.(),
              paymentId.toString()
            );
            this.logger.log(`Confirmed reservation ${reservationId} for payment ${paymentId}`);
          } else if (newStatus === PaymentStatus.FAILED || newStatus === PaymentStatus.CANCELLED) {
            await this.inventoryService?.releaseReservation(
              String(reservationId),
              `Payment ${newStatus}`
            );
            this.logger.log(`Released reservation ${reservationId} due to payment ${newStatus}`);
          }
        }
      } catch (invErr) {
        this.logger.warn(
          `Inventory reservation handling failed for payment ${paymentId}: ${
            invErr instanceof Error ? invErr.message : invErr
          }`
        );
      }
    }

    this.logger.log(
      `Payment ${paymentId} status updated from ${previousStatus} to ${newStatus}. ` +
        `${
          updateResult.type === 'none'
            ? 'No entity updated'
            : `${updateResult.type} ${updateResult.updated ? 'updated' : 'not updated'}`
        }`
    );
  }

  // Add payment retry logic with exponential backoff
  async retryPayment(
    paymentId: Types.ObjectId,
    options?: {
      paymentMethodId?: number;
      maxRetries?: number;
      metadata?: Record<string, any>;
    }
  ): Promise<{
    redirectUrl: string;
    invoiceId: string;
    paymentId?: string;
    attempt: PaymentAttempt;
  }> {
    const payment = await this.paymentModel.findById(paymentId);
    if (!payment) {
      throw new HttpException('Payment not found', HttpStatus.NOT_FOUND);
    }

    const maxRetries = options?.maxRetries || 3;
    if (payment.retryCount >= maxRetries) {
      throw new HttpException('Maximum retry attempts exceeded', HttpStatus.BAD_REQUEST);
    }

    // Check if payment is in a retryable state
    if (![PaymentStatus.FAILED, PaymentStatus.CANCELLED].includes(payment.status)) {
      throw new HttpException('Payment is not in a retryable state', HttpStatus.BAD_REQUEST);
    }

    const order = await this.orderModel.findById(payment.orderId);
    if (!order) {
      throw new HttpException('Associated order not found', HttpStatus.NOT_FOUND);
    }

    // Create new payment attempt
    const attemptId = `${paymentId}_retry_${payment.retryCount + 1}_${Date.now()}`;
    const attempt: PaymentAttempt = {
      attemptId,
      status: PaymentAttemptStatus.INITIATED,
      amountCents: payment.amountCents,
      paymentMethodId: options?.paymentMethodId || payment.paymentMethodId,
      initiatedAt: new Date(),
      completedAt: null,
      failureReason: null,
      gatewayResponse: null,
      metadata: options?.metadata || {},
    };

    // Update payment with new attempt
    await this.paymentModel.findByIdAndUpdate(paymentId, {
      $inc: { retryCount: 1 },
      $push: { attempts: attempt },
      $set: { status: PaymentStatus.PENDING },
    });

    // Execute payment with MyFatoorah
    try {
      const result = await this.executePayment({
        amount: payment.amountCents / 100,
        currency: payment.currency,
        paymentMethodId: options?.paymentMethodId || payment.paymentMethodId || 1,
        customerName:
          order.billingAddress?.fullName || (order as any)?.metadata?.customerName || 'Customer',
        customerEmail:
          (order as any)?.userEmail ||
          (order as any)?.email ||
          (order as any)?.customerEmail ||
          (order as any)?.metadata?.email ||
          undefined,
        customerMobile:
          (order as any)?.shipping?.address?.phoneNumber ||
          (order as any)?.metadata?.phone ||
          (order as any)?.metadata?.mobile ||
          undefined,
        orderId: payment.orderId ? payment.orderId.toString() : undefined,
        customerId: payment.customerId.toString(),
        metadata: {
          retryAttempt: payment.retryCount + 1,
          originalPaymentId: paymentId.toString(),
          ...options?.metadata,
        },
        enableMultipleVendors: payment.isMultiVendor,
        suppliers: payment.suppliers?.map((s) => ({
          supplierCode: s.supplierCode,
          amount: s.amountCents / 100,
          percentage: s.percentage,
        })),
      });

      // Update attempt with success
      await this.paymentModel.findOneAndUpdate(
        { _id: paymentId, 'attempts.attemptId': attemptId },
        {
          $set: {
            'attempts.$.status': PaymentAttemptStatus.PROCESSING,
            'attempts.$.gatewayResponse': JSON.stringify(result),
            invoiceId: result.invoiceId,
            paymentId: result.paymentId,
          },
        }
      );

      return {
        redirectUrl: result.redirectUrl,
        invoiceId: result.invoiceId,
        paymentId: result.paymentId,
        attempt,
      };
    } catch (error) {
      // Update attempt with failure
      await this.paymentModel.findOneAndUpdate(
        { _id: paymentId, 'attempts.attemptId': attemptId },
        {
          $set: {
            'attempts.$.status': PaymentAttemptStatus.FAILED,
            'attempts.$.failureReason': error instanceof Error ? error.message : 'Unknown error',
            'attempts.$.completedAt': new Date(),
          },
        }
      );

      throw error;
    }
  }

  // ExecutePayment - create invoice and get PaymentURL with circuit breaker and retry logic
  async executePayment(params: {
    amount: number;
    currency?: string;
    paymentMethodId?: number; // optional: 1 for default payment method
    customerName?: string;
    customerEmail?: string;
    customerMobile?: string;
    orderId?: string;
    customerId?: string;
    metadata?: Record<string, any>;
    enableMultipleVendors?: boolean;
    suppliers?: Array<{
      supplierCode: string;
      amount?: number;
      percentage?: number;
      [k: string]: any;
    }>;
    // Fields aligned with MyFatoorah ExecutePayment example
    language?: string; // 'en' | 'ar'
    mobileCountryCode?: string; // e.g. '+965'
    customerCivilId?: number | string;
    userDefinedField?: string;
    expiryDate?: string;
    customerAddress?: {
      Block?: string;
      Street?: string;
      HouseBuildingNo?: string;
      Address?: string;
      AddressInstructions?: string;
    };
    invoiceItems?: Array<{
      ItemName: string;
      Quantity: number;
      UnitPrice: number;
      Description?: string;
    }>;
  }): Promise<{
    redirectUrl: string;
    invoiceId: string;
    paymentId?: string;
    payment: PaymentDocument;
  }> {
    const {
      amount,
      currency = 'KWD',
      paymentMethodId = 1,
      customerName,
      customerEmail,
      customerMobile,
      orderId,
      customerId,
      metadata,
      enableMultipleVendors,
      suppliers,
      language: languageParam,
      mobileCountryCode: mobileCountryCodeParam,
      customerCivilId,
      userDefinedField,
      expiryDate,
      customerAddress,
      invoiceItems,
    } = params;

    // Resolve customerId: use provided value, otherwise derive from orderId if available
    let resolvedCustomerId: string | undefined = customerId;
    if (!resolvedCustomerId && orderId && Types.ObjectId.isValid(String(orderId))) {
      try {
        const ord = await this.orderModel.findById(orderId).lean();
        resolvedCustomerId = ord?.userId?.toString?.();
      } catch (e) {
        // ignore and validate below
      }
    }

    // Validate presence and format of customerId since Payment schema requires it
    if (!resolvedCustomerId || !Types.ObjectId.isValid(String(resolvedCustomerId))) {
      throw new HttpException(
        'customerId is required and must be a valid ObjectId',
        HttpStatus.BAD_REQUEST
      );
    }

    // Normalize mobile fields for MyFatoorah (split country code if present)
    let mobileCountryCode: string | undefined = mobileCountryCodeParam;
    let customerMobileNormalized: string | undefined = customerMobile;
    if (customerMobile) {
      const raw = String(customerMobile).trim();
      // If explicit mobileCountryCode provided, only strip non-digits from mobile
      if (mobileCountryCode) {
        customerMobileNormalized = raw.replace(/\D/g, '');
      } else {
        const m = raw.match(/^(\+\d{1,3})(.*)$/);
        if (m) {
          mobileCountryCode = m[1];
          customerMobileNormalized = (m[2] || '').replace(/\D/g, '');
        } else {
          customerMobileNormalized = raw.replace(/\D/g, '');
        }
      }
    }

    // Determine language: allow param override, else env, default 'en'
    let lang = String(languageParam || process.env.MYFATOORAH_LANGUAGE || 'en').toLowerCase();
    lang = lang === 'ar' ? 'ar' : 'en';

    try {
      // Validate/fallback PaymentMethodId: if a direct payment method is chosen without card data, fallback to 1
      let resolvedPaymentMethodId = paymentMethodId;
      if (resolvedPaymentMethodId > 0) {
        try {
          const methodsResp = await this.initiatePayment(amount, currency);
          const paymentMethods =
            methodsResp?.Data?.PaymentMethods || methodsResp?.PaymentMethods || [];
          const chosen = paymentMethods.find(
            (m: any) => Number(m?.PaymentMethodId) === Number(resolvedPaymentMethodId)
          );
          if (!chosen) {
            this.logger.warn(
              `PaymentMethodId ${resolvedPaymentMethodId} not found in InitiatePayment list. Falling back to 1 (default payment method).`
            );
            resolvedPaymentMethodId = 1;
          } else if (chosen?.IsDirectPayment) {
            this.logger.warn(
              `PaymentMethodId ${resolvedPaymentMethodId} is a direct method and requires card data. Falling back to 1 (default payment method).`
            );
            resolvedPaymentMethodId = 1;
          }
        } catch (e) {
          this.logger.warn(
            'Failed to verify PaymentMethodId via InitiatePayment; falling back to 1 (default payment method).'
          );
          resolvedPaymentMethodId = 1;
        }
      }

      // Normalize CustomerCivilId: include only if primitive and non-empty
      let customerCivilIdNormalized: number | string | undefined = undefined;
      if (typeof customerCivilId === 'number' && Number.isFinite(customerCivilId)) {
        customerCivilIdNormalized = customerCivilId;
      } else if (typeof customerCivilId === 'string') {
        const s = customerCivilId.trim();
        if (s !== '') customerCivilIdNormalized = /^\d+$/.test(s) ? Number(s) : s;
      }

      const body: any = {
        PaymentMethodId: String(resolvedPaymentMethodId),
        InvoiceValue: amount,
        DisplayCurrencyIso: currency,
        CallBackUrl: this.callbackUrl,
        ErrorUrl: this.errorUrl,
        CustomerName: customerName,
        CustomerEmail: customerEmail,
        CustomerMobile: customerMobileNormalized,
        ...(mobileCountryCode ? { MobileCountryCode: mobileCountryCode } : {}),
        Language: lang,
        UserDefinedField: typeof userDefinedField !== 'undefined' ? userDefinedField : orderId, // helpful mapping
        CustomerReference: resolvedCustomerId,
        ...(typeof customerCivilIdNormalized !== 'undefined'
          ? { CustomerCivilId: customerCivilIdNormalized }
          : {}),
        ...(expiryDate ? { ExpiryDate: expiryDate } : {}),
      };

      // Multi-vendor (Multiple Suppliers) support
      const useMultiVendors =
        enableMultipleVendors && Array.isArray(suppliers) && suppliers.length > 0;
      if (useMultiVendors) {
        // Compute allocations if only percentages provided
        let computed = suppliers.map((s) => ({ ...s }));
        const hasAnyAmount = computed.some((s) => typeof s.amount === 'number');
        if (!hasAnyAmount) {
          // fall back to percentage-based allocation
          const totalPct = computed.reduce((acc, s) => acc + (s.percentage || 0), 0);
          if (totalPct > 0) {
            let remaining = amount;
            computed = computed.map((s, idx) => {
              const isLast = idx === computed.length - 1;
              let share = Math.round(((s.percentage || 0) / 100) * amount * 100) / 100; // 2 decimals
              if (isLast) share = Math.round(remaining * 100) / 100;
              remaining = Math.max(0, Math.round((remaining - share) * 100) / 100);
              return { ...s, amount: share };
            });
          }
        }
        // Build Suppliers payload (keeping multiple commonly used keys for compatibility)
        const suppliersPayload = computed
          .filter((s) => s.supplierCode && typeof s.amount === 'number')
          .map((s) => ({
            SupplierCode: s.supplierCode,
            ProposedShare: s.amount,
            SupplierValue: s.amount,
            ShareAmount: s.amount,
            ...(s.meta ? { Meta: s.meta } : {}),
          }));
        if (suppliersPayload.length) {
          body.Suppliers = suppliersPayload;
        }
      }

      // Include optional address and items per MyFatoorah example
      if (
        customerAddress &&
        Object.values(customerAddress).some((v) => v != null && String(v).length > 0)
      ) {
        body.CustomerAddress = customerAddress;
      }
      if (Array.isArray(invoiceItems) && invoiceItems.length > 0) {
        body.InvoiceItems = invoiceItems.map((it) => ({
          ItemName: it.ItemName,
          Quantity: it.Quantity,
          UnitPrice: it.UnitPrice,
          ...(it.Description ? { Description: it.Description } : {}),
        }));
      }

      this.logger.debug(`ExecutePayment request: ${JSON.stringify(body)}`);

      // Execute payment with circuit breaker and retry logic (with on-error fallback to PaymentMethodId=1)
      const primaryResult = await this.retryUtil.executeWithRetry(async () => {
        return await this.circuitBreaker.execute(async () => {
          const res = await this.api.post('/v2/ExecutePayment', body);
          this.logger.debug(`ExecutePayment response: ${JSON.stringify(res.data)}`);
          return res.data;
        });
      }, `ExecutePayment for ${orderId || 'unknown order'}`);

      let effectiveResponseData: any | undefined = undefined;
      if (!primaryResult.success || !primaryResult.result) {
        const primaryError: any = primaryResult.lastError || new Error('ExecutePayment failed');
        const status = primaryError?.response?.status;

        // If a specific PaymentMethodId was requested and gateway rejected with 400, retry with default payment method (1)
        if (Number(resolvedPaymentMethodId) > 1 && status === 400) {
          this.logger.warn(
            `ExecutePayment returned 400 with PaymentMethodId ${resolvedPaymentMethodId}; retrying with PaymentMethodId=1 (default payment method).`
          );
          body.PaymentMethodId = '1';
          this.logger.debug(`ExecutePayment request (fallback): ${JSON.stringify(body)}`);
          try {
            effectiveResponseData = await this.circuitBreaker.execute(async () => {
              const res = await this.api.post('/v2/ExecutePayment', body);
              this.logger.debug(`ExecutePayment response (fallback): ${JSON.stringify(res.data)}`);
              return res.data;
            });
          } catch (e2: any) {
            return this.handleAxiosError(e2, 'ExecutePayment failed');
          }
        } else {
          this.logger.error(
            `ExecutePayment failed after ${primaryResult.attempts} attempts: ${primaryError.message}`
          );
          return this.handleAxiosError(primaryError, 'ExecutePayment failed');
        }
      } else {
        effectiveResponseData = primaryResult.result;
      }

      const data =
        effectiveResponseData?.Data || effectiveResponseData?.data || effectiveResponseData; // be tolerant to casing

      const invoiceId =
        data?.InvoiceId?.toString?.() || data?.InvoiceId || data?.InvoiceId?.toString?.();
      const paymentUrl = data?.PaymentURL || data?.PaymentUrl || data?.paymentURL;
      const paymentId = data?.PaymentId || data?.PaymentID;

      if (!paymentUrl || !invoiceId) {
        return this.handleAxiosError(
          new HttpException('Invalid response from MyFatoorah', HttpStatus.BAD_GATEWAY),
          'ExecutePayment failed'
        );
      }

      // Create initial payment attempt
      const attemptId = `${Date.now()}_initial`;
      const initialAttempt: PaymentAttempt = {
        attemptId,
        status: PaymentAttemptStatus.INITIATED,
        amountCents: Math.round(amount * 100),
        invoiceId: invoiceId?.toString?.() || invoiceId,
        paymentId: paymentId?.toString?.() || paymentId,
        paymentMethodId: paymentMethodId || null,
        initiatedAt: new Date(),
        completedAt: null,
        failureReason: null,
        gatewayResponse: JSON.stringify(data),
        metadata: metadata || {},
      };

      // Create initial status change
      const initialStatusChange: PaymentStatusChange = {
        status: PaymentStatus.PENDING,
        timestamp: new Date(),
        reason: 'Payment initiated',
        triggeredBy: 'system',
        metadata: { executeResponse: data },
      };

      // Prepare vendor allocations for multi-vendor payments
      let vendorAllocations: any[] = [];
      if (useMultiVendors && suppliers) {
        vendorAllocations = suppliers.map((supplier: any) => ({
          vendorId:
            supplier.vendorId && Types.ObjectId.isValid(String(supplier.vendorId))
              ? new Types.ObjectId(String(supplier.vendorId))
              : undefined,
          vendorName:
            supplier.vendorName || String(supplier.supplierCode || supplier.vendorId || 'Vendor'),
          supplierCode: supplier.supplierCode || '',
          amountCents: Math.round((supplier.amount || 0) * 100),
          percentage: supplier.percentage || 0,
          metadata: supplier.meta || {},
        }));
        // Filter out entries without a valid vendorId to satisfy schema requirement
        vendorAllocations = vendorAllocations.filter((va) => va.vendorId);
      }

      const payment = await this.paymentModel.create({
        orderId:
          orderId && Types.ObjectId.isValid(String(orderId))
            ? new Types.ObjectId(String(orderId))
            : undefined,
        customerId: resolvedCustomerId ? new Types.ObjectId(resolvedCustomerId) : undefined,
        currency,
        amountCents: Math.round(amount * 100),
        invoiceId: invoiceId?.toString?.() || invoiceId,
        paymentId: paymentId?.toString?.() || paymentId,
        paymentMethodId: paymentMethodId || null,
        isMultiVendor: !!useMultiVendors,
        suppliers: vendorAllocations,
        status: PaymentStatus.PENDING,
        statusHistory: [initialStatusChange],
        attempts: [initialAttempt],
        retryCount: 0,
        customerInfo: {
          name: customerName,
          email: customerEmail,
          mobile: customerMobile,
        },
        callbackUrl: this.callbackUrl,
        errorUrl: this.errorUrl,
        reservationId:
          metadata && (metadata as any).reservationId
            ? String((metadata as any).reservationId)
            : null,
        metadata: {
          executeResponse: data,
          ...(orderId && !Types.ObjectId.isValid(String(orderId))
            ? { originalOrderId: String(orderId) }
            : {}),
          ...metadata,
        },
      });

      return { redirectUrl: paymentUrl, invoiceId, paymentId, payment };
    } catch (e: any) {
      this.handleAxiosError(e, 'ExecutePayment failed');
    }
  }

  // GetPaymentStatus with circuit breaker and retry logic
  async getPaymentStatus(params: { invoiceId?: string; paymentId?: string }): Promise<any> {
    const { invoiceId, paymentId } = params;
    const KeyType = invoiceId ? 'InvoiceId' : 'PaymentId';
    const Key = invoiceId || paymentId;
    if (!Key) throw new HttpException('invoiceId or paymentId is required', HttpStatus.BAD_REQUEST);

    try {
      // Use reconciliation retry config for status checks
      const retryResult = await this.reconciliationRetryUtil.executeWithRetry(async () => {
        return await this.circuitBreaker.execute(async () => {
          const res = await this.api.post('/v2/GetPaymentStatus', { Key, KeyType });
          return res.data;
        });
      }, `GetPaymentStatus for ${Key}`);

      if (!retryResult.success || !retryResult.result) {
        const error = retryResult.lastError || new Error('GetPaymentStatus failed after retries');
        this.logger.error(
          `GetPaymentStatus failed after ${retryResult.attempts} attempts: ${error.message}`
        );
        return this.handleAxiosError(error, 'GetPaymentStatus failed');
      }

      const data = retryResult.result;
      await this.syncPaymentFromStatusResponse(data);
      return data;
    } catch (e: any) {
      this.handleAxiosError(e, 'GetPaymentStatus failed');
    }
  }

  // Refunds
  async makeRefund(params: {
    paymentId?: string;
    invoiceId?: string;
    amountCents?: number;
    amount?: number;
    comment?: string;
  }): Promise<any> {
    const { paymentId, invoiceId, amountCents, comment } = params;
    const KeyType = invoiceId ? 'InvoiceId' : 'PaymentId';
    const Key = invoiceId || paymentId;
    if (!Key) throw new HttpException('paymentId or invoiceId is required', HttpStatus.BAD_REQUEST);

    try {
      const body: any = { Key, KeyType, amountCents };
      if (amountCents) body.Amount = amountCents;
      if (comment) body.Comment = comment;
      const res = await this.api.post('/v2/MakeRefund', body);
      return res.data;
    } catch (e: any) {
      this.handleAxiosError(e, 'MakeRefund failed');
    }
  }

  async getRefundStatus(params: {
    refundReference?: string;
    invoiceId?: string;
    paymentId?: string;
  }): Promise<any> {
    const { refundReference, invoiceId, paymentId } = params;
    const KeyType = invoiceId ? 'InvoiceId' : paymentId ? 'PaymentId' : 'RefundReference';
    const Key = invoiceId || paymentId || refundReference;
    if (!Key)
      throw new HttpException(
        'refundReference or invoiceId/paymentId is required',
        HttpStatus.BAD_REQUEST
      );

    try {
      const res = await this.api.post('/v2/GetRefundStatus', { Key, KeyType });
      return res.data;
    } catch (e: any) {
      this.handleAxiosError(e, 'GetRefundStatus failed');
    }
  }

  // Webhook handling
  verifyWebhookSignature(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>
  ): boolean {
    const headerName = (
      process.env.MYFATOORAH_WEBHOOK_SIGNATURE_HEADER || 'x-myfatoorah-signature'
    ).toLowerCase();
    const signatureHeader = (headers[headerName] || headers['X-MyFatoorah-Signature' as any]) as
      | string
      | string[]
      | undefined;
    const signature = Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader;
    const secret = process.env.MYFATOORAH_WEBHOOK_SECRET || '';
    if (!secret) return false;
    try {
      const hmac = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
      if (
        signature &&
        (signature === hmac || signature === Buffer.from(hmac, 'hex').toString('base64'))
      ) {
        return true;
      }
    } catch (e) {
      this.logger.error('Webhook signature verification error', e as any);
    }
    return false;
  }

  hashEventKey(rawBody: Buffer): string {
    return crypto.createHash('sha256').update(rawBody).digest('hex');
  }

  async recordWebhookEvent(
    rawBody: Buffer,
    payload: any,
    headers: Record<string, any>
  ): Promise<{ alreadyProcessed: boolean } & WebhookEventDocument> {
    const providerEventId =
      headers['x-event-id'] || headers['x-myfatoorah-eventid'] || headers['mf-event-id'];
    const eventType =
      headers['x-event-type'] || headers['x-myfatoorah-eventtype'] || headers['mf-event-type'];
    const signature =
      headers[
        (process.env.MYFATOORAH_WEBHOOK_SIGNATURE_HEADER || 'x-myfatoorah-signature').toLowerCase()
      ];
    const eventKey = (providerEventId as string) || this.hashEventKey(rawBody);

    try {
      const doc = await this.webhookModel.create({
        eventKey,
        providerEventId,
        eventType,
        signature,
        payload,
      });
      return Object.assign(doc, { alreadyProcessed: false });
    } catch (err: any) {
      // duplicate key => already processed
      if (err?.code === 11000) {
        const existing = await this.webhookModel.findOne({ eventKey }).lean();
        return Object.assign(existing as any, { alreadyProcessed: true });
      }
      throw err;
    }
  }

  // Enhanced webhook processing with order integration
  async processWebhookEvent(webhookEvent: WebhookEventDocument): Promise<void> {
    try {
      const payload = webhookEvent.payload;
      const invoiceId = payload?.Data?.InvoiceId || payload?.InvoiceId;
      const invoiceStatus = payload?.Data?.InvoiceStatus || payload?.InvoiceStatus;
      const paymentId =
        payload?.Data?.InvoiceTransactions?.[0]?.PaymentId || payload?.Data?.PaymentId;

      if (!invoiceId) {
        this.logger.warn('Webhook event missing invoice ID');
        return;
      }

      // Find payment by invoice ID
      const payment = await this.paymentModel.findOne({ invoiceId: String(invoiceId) });
      if (!payment) {
        this.logger.warn(`Payment not found for invoice ID: ${invoiceId}`);
        return;
      }

      // Map MyFatoorah status to our payment status
      const statusMap: Record<string, PaymentStatus> = {
        Paid: PaymentStatus.SUCCESS,
        PaidPartial: PaymentStatus.PARTIALLY_REFUNDED,
        Pending: PaymentStatus.PENDING,
        Canceled: PaymentStatus.CANCELLED,
        Failed: PaymentStatus.FAILED,
        Refunded: PaymentStatus.REFUNDED,
      };

      const newStatus = statusMap[invoiceStatus] || PaymentStatus.PENDING;

      // Update webhook event with payment reference
      await this.webhookModel.findByIdAndUpdate(webhookEvent._id, {
        $set: {
          paymentId: payment._id,
          orderId: payment.orderId,
          customerId: payment.customerId,
          externalPaymentId: paymentId,
          externalInvoiceId: invoiceId,
          processedData: {
            invoiceStatus,
            paymentStatus: newStatus,
            amount: payload?.Data?.InvoiceValue || payload?.InvoiceValue,
            currency: payload?.Data?.InvoiceDisplayValue || payload?.InvoiceDisplayValue,
          },
        },
      });

      // Sync payment status with comprehensive tracking
      await this.syncPaymentStatus(payment._id, newStatus, PaymentEventSource.WEBHOOK, {
        reason: `Webhook received: ${invoiceStatus}`,
        triggeredBy: 'webhook',
        webhookEventId: webhookEvent.eventKey,
        externalTransactionId: paymentId,
        gatewayResponse: payload,
      });

      // Update payment with comprehensive webhook data
      await this.updatePaymentFromWebhook(payment._id, payload, newStatus, webhookEvent.eventKey);

      // Update webhook event as processed
      await this.webhookModel.findByIdAndUpdate(webhookEvent._id, {
        $set: {
          status: 'processed',
          processedAt: new Date(),
          isSuccessful: true,
        },
      });

      this.logger.log(
        `Successfully processed webhook for payment ${payment._id}, status: ${newStatus}`
      );
    } catch (error) {
      this.logger.error('Error processing webhook event:', error);

      // Update webhook event with error
      await this.webhookModel.findByIdAndUpdate(webhookEvent._id, {
        $set: {
          status: 'failed',
          errorMessage: error instanceof Error ? error.message : 'Unknown error',
          lastAttemptAt: new Date(),
        },
        $inc: { attemptCount: 1 },
        $push: { errorHistory: error instanceof Error ? error.message : 'Unknown error' },
      });

      throw error;
    }
  }

  // Enhanced payment reconciliation
  async reconcilePayment(paymentId: Types.ObjectId): Promise<{
    payment: PaymentDocument;
    gatewayStatus: any;
    reconciled: boolean;
    discrepancies: string[];
  }> {
    const payment = await this.paymentModel.findById(paymentId);
    if (!payment) {
      throw new HttpException('Payment not found', HttpStatus.NOT_FOUND);
    }

    if (!payment.invoiceId && !payment.paymentId) {
      throw new HttpException('Payment missing gateway identifiers', HttpStatus.BAD_REQUEST);
    }

    try {
      // Get current status from MyFatoorah
      const gatewayStatus = await this.getPaymentStatus({
        invoiceId: payment.invoiceId || undefined,
        paymentId: payment.paymentId || undefined,
      });

      const gatewayInvoiceStatus =
        gatewayStatus?.Data?.InvoiceStatus || gatewayStatus?.InvoiceStatus;
      const gatewayAmount = gatewayStatus?.Data?.InvoiceValue || gatewayStatus?.InvoiceValue;

      // Map gateway status to our status
      const statusMap: Record<string, PaymentStatus> = {
        Paid: PaymentStatus.SUCCESS,
        PaidPartial: PaymentStatus.PARTIALLY_REFUNDED,
        Pending: PaymentStatus.PENDING,
        Canceled: PaymentStatus.CANCELLED,
        Failed: PaymentStatus.FAILED,
        Refunded: PaymentStatus.REFUNDED,
      };

      const expectedStatus = statusMap[gatewayInvoiceStatus] || PaymentStatus.PENDING;
      const discrepancies: string[] = [];
      let reconciled = true;

      // Check for status discrepancy
      if (payment.status !== expectedStatus) {
        discrepancies.push(`Status mismatch: local=${payment.status}, gateway=${expectedStatus}`);
        reconciled = false;

        // Update payment status
        await this.syncPaymentStatus(
          payment._id,
          expectedStatus,
          PaymentEventSource.RECONCILIATION_JOB,
          {
            reason: 'Reconciliation status update',
            triggeredBy: 'reconciliation',
            gatewayResponse: gatewayStatus,
          }
        );
      }

      // Check for amount discrepancy
      const gatewayAmountCents = Math.round((gatewayAmount || 0) * 100);
      if (gatewayAmountCents !== payment.amountCents) {
        discrepancies.push(
          `Amount mismatch: local=${payment.amountCents}, gateway=${gatewayAmountCents}`
        );
        reconciled = false;
      }

      // Update reconciliation timestamp
      await this.paymentModel.findByIdAndUpdate(paymentId, {
        $set: { lastReconciledAt: new Date() },
      });

      // Create reconciliation history record
      await this.paymentHistoryModel.create({
        paymentId: payment._id,
        orderId: payment.orderId,
        customerId: payment.customerId,
        eventType: PaymentEventType.RECONCILIATION,
        eventSource: PaymentEventSource.RECONCILIATION_JOB,
        previousStatus: payment.status,
        newStatus: expectedStatus,
        amountCents: payment.amountCents,
        currency: payment.currency,
        reason: reconciled
          ? 'Payment reconciled successfully'
          : 'Discrepancies found during reconciliation',
        eventTimestamp: new Date(),
        isSuccessful: reconciled,
        gatewayResponse: gatewayStatus,
        metadata: { discrepancies },
      });

      return {
        payment: (await this.paymentModel.findById(paymentId)) as PaymentDocument,
        gatewayStatus,
        reconciled,
        discrepancies,
      };
    } catch (error) {
      this.logger.error(`Reconciliation failed for payment ${paymentId}:`, error);

      // Create failed reconciliation record
      await this.paymentHistoryModel.create({
        paymentId: payment._id,
        orderId: payment.orderId,
        customerId: payment.customerId,
        eventType: PaymentEventType.RECONCILIATION,
        eventSource: PaymentEventSource.RECONCILIATION_JOB,
        previousStatus: payment.status,
        newStatus: payment.status,
        amountCents: payment.amountCents,
        currency: payment.currency,
        reason: 'Reconciliation failed',
        eventTimestamp: new Date(),
        isSuccessful: false,
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
        metadata: { error: error instanceof Error ? error.message : 'Unknown error' },
      });

      throw error;
    }
  }

  // Get payment history for customer
  async getCustomerPaymentHistory(
    customerId: string,
    filters?: {
      status?: PaymentStatus;
      dateFrom?: Date;
      dateTo?: Date;
      orderId?: string;
    },
    pagination?: { page: number; limit: number }
  ): Promise<{ payments: PaymentDocument[]; total: number }> {
    const query: any = { customerId: new Types.ObjectId(customerId) };

    if (filters?.status) {
      query.status = filters.status;
    }

    if (filters?.dateFrom || filters?.dateTo) {
      query.createdAt = {};
      if (filters.dateFrom) query.createdAt.$gte = filters.dateFrom;
      if (filters.dateTo) query.createdAt.$lte = filters.dateTo;
    }

    if (filters?.orderId) {
      query.orderId = new Types.ObjectId(filters.orderId);
    }

    const page = pagination?.page || 1;
    const limit = pagination?.limit || 10;
    const skip = (page - 1) * limit;

    const [payments, total] = await Promise.all([
      this.paymentModel
        .find(query)
        .populate('orderId', 'orderNumber orderStatus totals')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      this.paymentModel.countDocuments(query),
    ]);

    return { payments, total };
  }

  // Get payment history for vendor
  async getVendorPaymentHistory(
    vendorId: string,
    filters?: {
      status?: PaymentStatus;
      dateFrom?: Date;
      dateTo?: Date;
    },
    pagination?: { page: number; limit: number }
  ): Promise<{ payments: PaymentDocument[]; total: number }> {
    const query: any = { 'suppliers.vendorId': new Types.ObjectId(vendorId) };

    if (filters?.status) {
      query.status = filters.status;
    }

    if (filters?.dateFrom || filters?.dateTo) {
      query.createdAt = {};
      if (filters.dateFrom) query.createdAt.$gte = filters.dateFrom;
      if (filters.dateTo) query.createdAt.$lte = filters.dateTo;
    }

    const page = pagination?.page || 1;
    const limit = pagination?.limit || 10;
    const skip = (page - 1) * limit;

    const [payments, total] = await Promise.all([
      this.paymentModel
        .find(query)
        .populate('orderId', 'orderNumber orderStatus totals')
        .populate('customerId', 'email profile')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      this.paymentModel.countDocuments(query),
    ]);

    return { payments, total };
  }

  // Sync payment record based on GetPaymentStatus response
  private async syncPaymentFromStatusResponse(resp: any): Promise<void> {
    try {
      const invoiceId = resp?.Data?.InvoiceId || resp?.data?.InvoiceId || resp?.InvoiceId;
      const invoiceStatus =
        resp?.Data?.InvoiceStatus || resp?.data?.InvoiceStatus || resp?.InvoiceStatus;
      const paymentId = resp?.Data?.InvoiceTransactions?.[0]?.PaymentId || resp?.Data?.PaymentId;
      if (!invoiceId) return;

      const payment = await this.paymentModel.findOne({ invoiceId: String(invoiceId) });
      if (!payment) return;

      const statusMap: Record<string, PaymentStatus> = {
        Paid: PaymentStatus.SUCCESS,
        PaidPartial: PaymentStatus.PARTIALLY_REFUNDED,
        Pending: PaymentStatus.PENDING,
        Canceled: PaymentStatus.CANCELLED,
        Failed: PaymentStatus.FAILED,
        Refunded: PaymentStatus.REFUNDED,
      };

      const newStatus = statusMap[invoiceStatus] || PaymentStatus.PENDING;

      // Use comprehensive sync method
      await this.syncPaymentStatus(payment._id, newStatus, PaymentEventSource.API_CALL, {
        reason: `Status sync from GetPaymentStatus: ${invoiceStatus}`,
        triggeredBy: 'api_call',
        gatewayResponse: resp,
      });

      // Update payment with gateway payment ID if available
      if (paymentId && !payment.paymentId) {
        await this.paymentModel.findByIdAndUpdate(payment._id, {
          $set: { paymentId: String(paymentId) },
        });
      }
    } catch (e: any) {
      this.logger.warn(`Failed syncing payment from status response: ${e?.message || e}`);
    }
  }

  // Find payment by MyFatoorah invoice ID
  async findPaymentByInvoiceId(invoiceId: string): Promise<PaymentDocument | null> {
    return this.paymentModel.findOne({ invoiceId: String(invoiceId) });
  }

  // Get user role by customer ID
  async getUserRole(customerId: string): Promise<string | null> {
    try {
      const user = await this.userModel.findById(customerId).select('roles').lean();
      if (!user || !user.roles || user.roles.length === 0) {
        return null;
      }
      // Return the first role (primary role)
      return user.roles[0];
    } catch (error) {
      this.logger.error(`Error fetching user role for customerId ${customerId}:`, error);
      return null;
    }
  }

  // Update payment record from callback with comprehensive MyFatoorah data
  async updatePaymentFromCallback(
    paymentId: Types.ObjectId,
    gatewayResponse: any,
    newStatus: PaymentStatus
  ): Promise<void> {
    const data = gatewayResponse?.Data;
    if (!data) {
      this.logger.warn(`No data in gateway response for payment ${paymentId}`);
      return;
    }

    await this.updatePaymentWithMyFatoorahData(
      paymentId,
      data,
      newStatus,
      PaymentEventSource.CUSTOMER_ACTION,
      {
        reason: `Callback received: ${data.InvoiceStatus}`,
        triggeredBy: 'callback',
        callbackTimestamp: new Date(),
      }
    );
  }

  // Update payment record from webhook with comprehensive MyFatoorah data
  async updatePaymentFromWebhook(
    paymentId: Types.ObjectId,
    webhookPayload: any,
    newStatus: PaymentStatus,
    webhookEventId: string
  ): Promise<void> {
    const data = webhookPayload?.Data || webhookPayload;
    if (!data) {
      this.logger.warn(`No data in webhook payload for payment ${paymentId}`);
      return;
    }

    await this.updatePaymentWithMyFatoorahData(
      paymentId,
      data,
      newStatus,
      PaymentEventSource.WEBHOOK,
      {
        reason: `Webhook received: ${data.InvoiceStatus}`,
        triggeredBy: 'webhook',
        webhookEventId,
        webhookTimestamp: new Date(),
      }
    );
  }

  // Common method to update payment with MyFatoorah data
  private async updatePaymentWithMyFatoorahData(
    paymentId: Types.ObjectId,
    data: any,
    newStatus: PaymentStatus,
    eventSource: PaymentEventSource,
    eventMetadata: Record<string, any>
  ): Promise<void> {
    const payment = await this.paymentModel.findById(paymentId);
    if (!payment) {
      throw new HttpException('Payment not found', HttpStatus.NOT_FOUND);
    }

    const now = new Date();
    const updateData: any = {};

    // Update basic payment information from MyFatoorah response
    if (data.InvoiceId && !payment.invoiceId) {
      updateData.invoiceId = String(data.InvoiceId);
    }

    // Update payment ID from transactions if available
    if (data.InvoiceTransactions && Array.isArray(data.InvoiceTransactions)) {
      const transaction = data.InvoiceTransactions[0];
      if (transaction?.PaymentId && !payment.paymentId) {
        updateData.paymentId = String(transaction.PaymentId);
      }
      if (transaction?.PaymentGateway && !payment.paymentMethodId) {
        updateData.paymentMethodId = transaction.PaymentGateway;
      }
    }

    // Update customer information if not already present
    if (!payment.customerInfo || Object.keys(payment.customerInfo).length === 0) {
      const customerInfo: any = {};
      if (data.CustomerName) customerInfo.name = String(data.CustomerName);
      if (data.CustomerEmail) customerInfo.email = String(data.CustomerEmail);
      if (data.CustomerMobile) customerInfo.mobile = String(data.CustomerMobile);

      if (Object.keys(customerInfo).length > 0) {
        updateData.customerInfo = customerInfo;
      }
    }

    // Update metadata with comprehensive MyFatoorah data
    const sourceKey = eventSource === PaymentEventSource.CUSTOMER_ACTION ? 'callback' : 'webhook';
    const myfatoorahData = {
      invoiceReference: data.InvoiceReference,
      customerReference: data.CustomerReference,
      createdDate: data.CreatedDate,
      expiryDate: data.ExpiryDate,
      expiryTime: data.ExpiryTime,
      invoiceValue: data.InvoiceValue,
      invoiceDisplayValue: data.InvoiceDisplayValue,
      dueDeposit: data.DueDeposit,
      depositStatus: data.DepositStatus,
      comments: data.Comments,
      userDefinedField: data.UserDefinedField,
      invoiceItems: data.InvoiceItems,
      invoiceTransactions: data.InvoiceTransactions,
      suppliers: data.Suppliers,
      lastUpdated: now.toISOString(),
      [`${sourceKey}Received`]: true,
    };

    updateData.metadata = {
      ...payment.metadata,
      myfatoorah: {
        ...payment.metadata?.myfatoorah,
        ...myfatoorahData,
      },
      [`last${sourceKey.charAt(0).toUpperCase() + sourceKey.slice(1)}At`]: now,
    };

    // Update the payment record
    if (Object.keys(updateData).length > 0) {
      await this.paymentModel.findByIdAndUpdate(paymentId, { $set: updateData });
      this.logger.log(`Updated payment ${paymentId} with ${sourceKey} data from MyFatoorah`);
    }

    // Sync payment status with comprehensive tracking
    await this.syncPaymentStatus(paymentId, newStatus, eventSource, {
      ...eventMetadata,
      invoiceStatus: data.InvoiceStatus,
      gatewayPaymentId: data.InvoiceTransactions?.[0]?.PaymentId
        ? String(data.InvoiceTransactions[0].PaymentId)
        : undefined,
      gatewayResponse: data,
    });
  }

  private handleAxiosError(e: any, msg: string): never {
    const errMsg = e?.response?.data || e?.message || e;
    this.logger.error(msg, errMsg);
    throw new HttpException(
      typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg),
      e?.response?.status || HttpStatus.BAD_GATEWAY
    );
  }
}
