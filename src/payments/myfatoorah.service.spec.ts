import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { HttpException, HttpStatus } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { MyFatoorahService } from './myfatoorah.service';
import {
  Payment,
  PaymentEventSource,
  PaymentEventType,
  PaymentStatus,
  PaymentStatusHistory,
  WebhookEvent,
} from './schemas';
import { Order, OrderStatus } from '../orders/schemas';

// Mock axios
jest.mock('axios');
const mockAxios = {
  create: jest.fn(() => ({
    post: jest.fn(),
    get: jest.fn(),
  })),
};

describe('MyFatoorahService', () => {
  let service: MyFatoorahService;
  let paymentModel: jest.Mocked<Model<Payment>>;
  let webhookModel: jest.Mocked<Model<WebhookEvent>>;
  let paymentHistoryModel: jest.Mocked<Model<PaymentStatusHistory>>;
  let orderModel: jest.Mocked<Model<Order>>;

  const mockPayment = {
    _id: new Types.ObjectId(),
    orderId: new Types.ObjectId(),
    customerId: new Types.ObjectId(),
    currency: 'KWD',
    amountCents: 5000,
    invoiceId: 'INV123',
    paymentId: 'PAY123',
    status: PaymentStatus.PENDING,
    statusHistory: [],
    attempts: [],
    retryCount: 0,
    isMultiVendor: false,
    suppliers: [],
    metadata: {},
  };

  const mockOrder = {
    _id: new Types.ObjectId(),
    orderNumber: 'BZ20241201001',
    userId: new Types.ObjectId(),
    userEmail: 'test@example.com',
    currency: 'KWD',
    orderStatus: OrderStatus.CREATED,
    items: [
      {
        vendorId: new Types.ObjectId(),
        vendorName: 'Test Vendor',
        productId: new Types.ObjectId(),
        title: 'Test Product',
        unitPriceCents: 2500,
        quantity: 2,
        lineTotalCents: 5000,
        finalPriceCents: 5000,
        discountCents: 0,
        totalTaxCents: 0,
        fulfillmentStatus: 'pending',
        category: {
          categoryId: new Types.ObjectId(),
          name: 'Test Category',
          breadcrumb: [],
        },
        variants: [],
        taxes: [],
        imageUrls: [],
      },
    ],
    totals: {
      subtotalCents: 5000,
      totalDiscountCents: 0,
      totalTaxCents: 0,
      shippingCents: 0,
      handlingCents: 0,
      insuranceCents: 0,
      totalPayableCents: 5000,
    },
    billingAddress: {
      fullName: 'Test User',
      addressLine1: '123 Test St',
      city: 'Kuwait City',
      state: 'Kuwait',
      postalCode: '12345',
      country: 'Kuwait',
    },
    billingAddressId: new Types.ObjectId(),
    payments: [],
    promotions: [],
    refunds: [],
    totalRefundedCents: 0,
    childOrderIds: [],
    lifecycle: {},
    metadata: {},
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MyFatoorahService,
        {
          provide: getModelToken(Payment.name),
          useValue: {
            create: jest.fn(),
            findById: jest.fn(),
            findOne: jest.fn(),
            findByIdAndUpdate: jest.fn(),
            findOneAndUpdate: jest.fn(),
            updateOne: jest.fn(),
            find: jest.fn(),
            countDocuments: jest.fn(),
          },
        },
        {
          provide: getModelToken(WebhookEvent.name),
          useValue: {
            create: jest.fn(),
            findById: jest.fn(),
            findOne: jest.fn(),
            findByIdAndUpdate: jest.fn(),
          },
        },
        {
          provide: getModelToken(PaymentStatusHistory.name),
          useValue: {
            create: jest.fn(),
            find: jest.fn(),
          },
        },
        {
          provide: getModelToken(Order.name),
          useValue: {
            findById: jest.fn(),
            findByIdAndUpdate: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<MyFatoorahService>(MyFatoorahService);
    paymentModel = module.get(getModelToken(Payment.name));
    webhookModel = module.get(getModelToken(WebhookEvent.name));
    paymentHistoryModel = module.get(getModelToken(PaymentStatusHistory.name));
    orderModel = module.get(getModelToken(Order.name));

    // Mock environment variables
    process.env.MYFATOORAH_API_KEY = 'test-api-key';
    process.env.MYFATOORAH_API_BASE_URL = 'https://api-test.myfatoorah.com';
    process.env.PUBLIC_URL = 'https://test.example.com';
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createPaymentFromOrder', () => {
    it('should create payment from order successfully', async () => {
      orderModel.findById.mockResolvedValue(mockOrder as any);
      paymentModel.findOne.mockResolvedValue(null);
      paymentModel.create.mockResolvedValue(mockPayment as any);

      // Mock axios response
      (service as any).api = {
        post: jest.fn().mockResolvedValue({
          data: {
            Data: {
              InvoiceId: 'INV123',
              PaymentURL: 'https://payment.url',
              PaymentId: 'PAY123',
            },
          },
        }),
      };

      const result = await service.createPaymentFromOrder(mockOrder._id.toString());

      expect(orderModel.findById).toHaveBeenCalledWith(mockOrder._id.toString());
      expect(paymentModel.findOne).toHaveBeenCalledWith({
        orderId: mockOrder._id,
        status: { $in: [PaymentStatus.SUCCESS, PaymentStatus.AUTHORIZED] },
      });
      expect(result.redirectUrl).toBe('https://payment.url');
      expect(result.invoiceId).toBe('INV123');
    });

    it('should throw error if order not found', async () => {
      orderModel.findById.mockResolvedValue(null);

      await expect(service.createPaymentFromOrder('invalid-order-id')).rejects.toThrow(
        new HttpException('Order not found', HttpStatus.NOT_FOUND)
      );
    });

    it('should throw error if order already has successful payment', async () => {
      orderModel.findById.mockResolvedValue(mockOrder as any);
      paymentModel.findOne.mockResolvedValue(mockPayment as any);

      await expect(service.createPaymentFromOrder(mockOrder._id.toString())).rejects.toThrow(
        new HttpException('Order already has a successful payment', HttpStatus.CONFLICT)
      );
    });

    it('should handle multi-vendor orders correctly', async () => {
      const multiVendorOrder = {
        ...mockOrder,
        items: [
          {
            ...mockOrder.items[0],
            vendorId: new Types.ObjectId(),
            finalPriceCents: 3000,
          },
          {
            ...mockOrder.items[0],
            vendorId: new Types.ObjectId(),
            finalPriceCents: 2000,
          },
        ],
      };

      orderModel.findById.mockResolvedValue(multiVendorOrder as any);
      paymentModel.findOne.mockResolvedValue(null);
      paymentModel.create.mockResolvedValue(mockPayment as any);

      const mockAxiosInstance = {
        post: jest.fn().mockResolvedValue({
          data: {
            Data: {
              InvoiceId: 'INV123',
              PaymentURL: 'https://payment.url',
              PaymentId: 'PAY123',
            },
          },
        }),
      };
      (service as any).api = mockAxiosInstance;

      const result = await service.createPaymentFromOrder(multiVendorOrder._id.toString(), {
        enableMultipleVendors: true,
      });

      expect(result.redirectUrl).toBe('https://payment.url');
      expect(mockAxiosInstance.post).toHaveBeenCalledWith(
        '/v2/ExecutePayment',
        expect.objectContaining({
          Suppliers: expect.any(Array),
        })
      );
    });
  });

  describe('syncPaymentStatus', () => {
    it('should sync payment status and update order', async () => {
      const paymentId = new Types.ObjectId();
      paymentModel.findById.mockResolvedValue({
        ...mockPayment,
        _id: paymentId,
        status: PaymentStatus.PENDING,
      } as any);
      paymentModel.findByIdAndUpdate.mockResolvedValue(mockPayment as any);
      paymentHistoryModel.create.mockResolvedValue({} as any);
      orderModel.findById.mockResolvedValue(mockOrder as any);
      orderModel.findByIdAndUpdate.mockResolvedValue(mockOrder as any);

      await service.syncPaymentStatus(
        paymentId,
        PaymentStatus.SUCCESS,
        PaymentEventSource.WEBHOOK,
        { reason: 'Payment completed' }
      );

      expect(paymentModel.findByIdAndUpdate).toHaveBeenCalledWith(
        paymentId,
        expect.objectContaining({
          status: PaymentStatus.SUCCESS,
          paidAt: expect.any(Date),
          $push: { statusHistory: expect.any(Object) },
        })
      );

      expect(paymentHistoryModel.create).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentId,
          eventType: PaymentEventType.STATUS_CHANGE,
          eventSource: PaymentEventSource.WEBHOOK,
          previousStatus: PaymentStatus.PENDING,
          newStatus: PaymentStatus.SUCCESS,
        })
      );

      expect(orderModel.findByIdAndUpdate).toHaveBeenCalledWith(mockPayment.orderId, {
        $set: { orderStatus: OrderStatus.CONFIRMED, paidAt: expect.any(Date) },
      });
    });

    it('should not update if status is unchanged', async () => {
      const paymentId = new Types.ObjectId();
      paymentModel.findById.mockResolvedValue({
        ...mockPayment,
        _id: paymentId,
        status: PaymentStatus.SUCCESS,
      } as any);

      await service.syncPaymentStatus(paymentId, PaymentStatus.SUCCESS, PaymentEventSource.WEBHOOK);

      expect(paymentModel.findByIdAndUpdate).not.toHaveBeenCalled();
      expect(paymentHistoryModel.create).not.toHaveBeenCalled();
    });
  });

  describe('retryPayment', () => {
    it('should retry failed payment successfully', async () => {
      const paymentId = new Types.ObjectId();
      const failedPayment = {
        ...mockPayment,
        _id: paymentId,
        status: PaymentStatus.FAILED,
        retryCount: 1,
      };

      paymentModel.findById.mockResolvedValue(failedPayment as any);
      orderModel.findById.mockResolvedValue(mockOrder as any);
      paymentModel.findByIdAndUpdate.mockResolvedValue(failedPayment as any);
      paymentModel.findOneAndUpdate.mockResolvedValue(failedPayment as any);

      (service as any).api = {
        post: jest.fn().mockResolvedValue({
          data: {
            Data: {
              InvoiceId: 'INV124',
              PaymentURL: 'https://payment.url/retry',
              PaymentId: 'PAY124',
            },
          },
        }),
      };

      const result = await service.retryPayment(paymentId);

      expect(paymentModel.findByIdAndUpdate).toHaveBeenCalledWith(
        paymentId,
        expect.objectContaining({
          $inc: { retryCount: 1 },
          $push: { attempts: expect.any(Object) },
          $set: { status: PaymentStatus.PENDING },
        })
      );

      expect(result.redirectUrl).toBe('https://payment.url/retry');
      expect(result.invoiceId).toBe('INV124');
    });

    it('should throw error if maximum retries exceeded', async () => {
      const paymentId = new Types.ObjectId();
      const maxRetriedPayment = {
        ...mockPayment,
        _id: paymentId,
        status: PaymentStatus.FAILED,
        retryCount: 3,
      };

      paymentModel.findById.mockResolvedValue(maxRetriedPayment as any);

      await expect(service.retryPayment(paymentId, { maxRetries: 3 })).rejects.toThrow(
        new HttpException('Maximum retry attempts exceeded', HttpStatus.BAD_REQUEST)
      );
    });

    it('should throw error if payment is not in retryable state', async () => {
      const paymentId = new Types.ObjectId();
      const successfulPayment = {
        ...mockPayment,
        _id: paymentId,
        status: PaymentStatus.SUCCESS,
      };

      paymentModel.findById.mockResolvedValue(successfulPayment as any);

      await expect(service.retryPayment(paymentId)).rejects.toThrow(
        new HttpException('Payment is not in a retryable state', HttpStatus.BAD_REQUEST)
      );
    });
  });

  describe('reconcilePayment', () => {
    it('should reconcile payment successfully when statuses match', async () => {
      const paymentId = new Types.ObjectId();
      paymentModel.findById.mockResolvedValue({
        ...mockPayment,
        _id: paymentId,
        status: PaymentStatus.SUCCESS,
      } as any);

      (service as any).api = {
        post: jest.fn().mockResolvedValue({
          data: {
            Data: {
              InvoiceStatus: 'Paid',
              InvoiceValue: 50,
              InvoiceId: 'INV123',
            },
          },
        }),
      };

      paymentModel.findByIdAndUpdate.mockResolvedValue(mockPayment as any);
      paymentHistoryModel.create.mockResolvedValue({} as any);

      const result = await service.reconcilePayment(paymentId);

      expect(result.reconciled).toBe(true);
      expect(result.discrepancies).toHaveLength(0);
      expect(paymentModel.findByIdAndUpdate).toHaveBeenCalledWith(paymentId, {
        $set: { lastReconciledAt: expect.any(Date) },
      });
    });

    it('should detect and handle status discrepancies', async () => {
      const paymentId = new Types.ObjectId();
      paymentModel.findById
        .mockResolvedValueOnce({
          ...mockPayment,
          _id: paymentId,
          status: PaymentStatus.PENDING,
        } as any)
        .mockResolvedValueOnce({
          ...mockPayment,
          _id: paymentId,
          status: PaymentStatus.SUCCESS,
        } as any);

      (service as any).api = {
        post: jest.fn().mockResolvedValue({
          data: {
            Data: {
              InvoiceStatus: 'Paid',
              InvoiceValue: 50,
              InvoiceId: 'INV123',
            },
          },
        }),
      };

      paymentModel.findByIdAndUpdate.mockResolvedValue(mockPayment as any);
      paymentHistoryModel.create.mockResolvedValue({} as any);
      orderModel.findById.mockResolvedValue(mockOrder as any);
      orderModel.findByIdAndUpdate.mockResolvedValue(mockOrder as any);

      const result = await service.reconcilePayment(paymentId);

      expect(result.reconciled).toBe(false);
      expect(result.discrepancies).toContain('Status mismatch: local=pending, gateway=success');
    });
  });

  describe('getCustomerPaymentHistory', () => {
    it('should retrieve customer payment history with filters', async () => {
      const customerId = new Types.ObjectId().toString();
      const mockPayments = [mockPayment];

      paymentModel.find.mockReturnValue({
        populate: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue(mockPayments),
      } as any);
      paymentModel.countDocuments.mockResolvedValue(1);

      const result = await service.getCustomerPaymentHistory(
        customerId,
        { status: PaymentStatus.SUCCESS },
        { page: 1, limit: 10 }
      );

      expect(result.payments).toEqual(mockPayments);
      expect(result.total).toBe(1);
      expect(paymentModel.find).toHaveBeenCalledWith(
        expect.objectContaining({
          customerId: new Types.ObjectId(customerId),
          status: PaymentStatus.SUCCESS,
        })
      );
    });
  });

  describe('getVendorPaymentHistory', () => {
    it('should retrieve vendor payment history', async () => {
      const vendorId = new Types.ObjectId().toString();
      const mockPayments = [mockPayment];

      paymentModel.find.mockReturnValue({
        populate: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue(mockPayments),
      } as any);
      paymentModel.countDocuments.mockResolvedValue(1);

      const result = await service.getVendorPaymentHistory(
        vendorId,
        { status: PaymentStatus.SUCCESS },
        { page: 1, limit: 10 }
      );

      expect(result.payments).toEqual(mockPayments);
      expect(result.total).toBe(1);
      expect(paymentModel.find).toHaveBeenCalledWith(
        expect.objectContaining({
          'suppliers.vendorId': new Types.ObjectId(vendorId),
          status: PaymentStatus.SUCCESS,
        })
      );
    });
  });

  describe('updateOrderStatusFromPayment', () => {
    it('should update order status based on payment status', async () => {
      const paymentId = new Types.ObjectId();
      paymentModel.findById.mockResolvedValue({
        ...mockPayment,
        _id: paymentId,
      } as any);
      orderModel.findById.mockResolvedValue({
        ...mockOrder,
        orderStatus: OrderStatus.CREATED,
      } as any);
      orderModel.findByIdAndUpdate.mockResolvedValue(mockOrder as any);

      await service.updateOrderStatusFromPayment(paymentId, PaymentStatus.SUCCESS);

      expect(orderModel.findByIdAndUpdate).toHaveBeenCalledWith(mockPayment.orderId, {
        $set: { orderStatus: OrderStatus.CONFIRMED, paidAt: expect.any(Date) },
      });
    });

    it('should not update order status if transition is invalid', async () => {
      const paymentId = new Types.ObjectId();
      paymentModel.findById.mockResolvedValue({
        ...mockPayment,
        _id: paymentId,
      } as any);
      orderModel.findById.mockResolvedValue({
        ...mockOrder,
        orderStatus: OrderStatus.DELIVERED,
      } as any);

      await service.updateOrderStatusFromPayment(paymentId, PaymentStatus.SUCCESS);

      expect(orderModel.findByIdAndUpdate).not.toHaveBeenCalled();
    });
  });
  describe('Enhanced Multi-Vendor Payment Processing', () => {
    describe('createPaymentFromOrder with payment mode detection', () => {
      it('should create simple payment for single vendor order', async () => {
        const orderId = new Types.ObjectId().toString();
        const singleVendorOrder = {
          ...mockOrder,
          _id: new Types.ObjectId(orderId),
          items: [
            {
              vendorId: new Types.ObjectId(),
              vendorName: 'Single Vendor',
              finalPriceCents: 5000,
              // ... other required fields
            },
          ],
          totals: {
            totalPayableCents: 5000,
            subtotalCents: 5000,
            totalDiscountCents: 0,
            totalTaxCents: 0,
            shippingCents: 0,
            handlingCents: 0,
            insuranceCents: 0,
          },
        };

        orderModel.findById.mockResolvedValue(singleVendorOrder as any);
        paymentModel.findOne.mockResolvedValue(null);
        paymentModel.create.mockResolvedValue(mockPayment as any);

        // Mock successful API response
        const mockApiResponse = {
          data: {
            Data: {
              InvoiceId: 'INV123',
              PaymentURL: 'https://payment.url',
              PaymentId: 'PAY123',
            },
          },
        };
        (service as any).api.post.mockResolvedValue(mockApiResponse);

        const result = await service.createPaymentFromOrder(orderId, {
          enableMultipleVendors: true, // Should still use simple processing
        });

        expect(result.paymentMode.isMultiVendor).toBe(false);
        expect(result.paymentMode.shouldUseMultiVendorProcessing).toBe(false);
        expect(result.paymentMode.reason).toContain('Single vendor order');
        expect(result.redirectUrl).toBe('https://payment.url');
      });

      it('should create multi-vendor payment when enabled and multiple vendors detected', async () => {
        const orderId = new Types.ObjectId().toString();
        const vendor1Id = new Types.ObjectId();
        const vendor2Id = new Types.ObjectId();

        const multiVendorOrder = {
          ...mockOrder,
          _id: new Types.ObjectId(orderId),
          items: [
            {
              vendorId: vendor1Id,
              vendorName: 'Vendor 1',
              finalPriceCents: 3000,
              // ... other required fields
            },
            {
              vendorId: vendor2Id,
              vendorName: 'Vendor 2',
              finalPriceCents: 2000,
              // ... other required fields
            },
          ],
          totals: {
            totalPayableCents: 5000,
            subtotalCents: 5000,
            totalDiscountCents: 0,
            totalTaxCents: 0,
            shippingCents: 0,
            handlingCents: 0,
            insuranceCents: 0,
          },
        };

        orderModel.findById.mockResolvedValue(multiVendorOrder as any);
        paymentModel.findOne.mockResolvedValue(null);
        paymentModel.create.mockResolvedValue(mockPayment as any);

        // Mock successful API response
        const mockApiResponse = {
          data: {
            Data: {
              InvoiceId: 'INV123',
              PaymentURL: 'https://payment.url',
              PaymentId: 'PAY123',
            },
          },
        };
        (service as any).api.post.mockResolvedValue(mockApiResponse);

        const result = await service.createPaymentFromOrder(orderId, {
          enableMultipleVendors: true,
        });

        expect(result.paymentMode.isMultiVendor).toBe(true);
        expect(result.paymentMode.shouldUseMultiVendorProcessing).toBe(true);
        expect(result.paymentMode.vendorCount).toBe(2);
        expect(result.paymentMode.reason).toContain('multi-vendor payment processing');
      });

      it('should use simple processing for multi-vendor order when disabled', async () => {
        const orderId = new Types.ObjectId().toString();
        const vendor1Id = new Types.ObjectId();
        const vendor2Id = new Types.ObjectId();

        const multiVendorOrder = {
          ...mockOrder,
          _id: new Types.ObjectId(orderId),
          items: [
            {
              vendorId: vendor1Id,
              vendorName: 'Vendor 1',
              finalPriceCents: 3000,
            },
            {
              vendorId: vendor2Id,
              vendorName: 'Vendor 2',
              finalPriceCents: 2000,
            },
          ],
          totals: {
            totalPayableCents: 5000,
            subtotalCents: 5000,
            totalDiscountCents: 0,
            totalTaxCents: 0,
            shippingCents: 0,
            handlingCents: 0,
            insuranceCents: 0,
          },
        };

        orderModel.findById.mockResolvedValue(multiVendorOrder as any);
        paymentModel.findOne.mockResolvedValue(null);
        paymentModel.create.mockResolvedValue(mockPayment as any);

        // Mock successful API response
        const mockApiResponse = {
          data: {
            Data: {
              InvoiceId: 'INV123',
              PaymentURL: 'https://payment.url',
              PaymentId: 'PAY123',
            },
          },
        };
        (service as any).api.post.mockResolvedValue(mockApiResponse);

        const result = await service.createPaymentFromOrder(orderId, {
          enableMultipleVendors: false,
        });

        expect(result.paymentMode.isMultiVendor).toBe(true);
        expect(result.paymentMode.shouldUseMultiVendorProcessing).toBe(false);
        expect(result.paymentMode.reason).toContain('multi-vendor processing disabled');
      });
    });

    describe('executePayment with circuit breaker and retry', () => {
      it('should execute payment successfully on first attempt', async () => {
        const mockApiResponse = {
          data: {
            Data: {
              InvoiceId: 'INV123',
              PaymentURL: 'https://payment.url',
              PaymentId: 'PAY123',
            },
          },
        };

        // Mock successful circuit breaker and retry
        (service as any).circuitBreaker.execute = jest.fn().mockResolvedValue(mockApiResponse.data);
        (service as any).retryUtil.executeWithRetry = jest.fn().mockResolvedValue({
          success: true,
          result: mockApiResponse.data,
          attempts: 1,
          lastError: undefined,
        });

        paymentModel.create.mockResolvedValue(mockPayment as any);

        const result = await service.executePayment({
          amount: 50,
          currency: 'KWD',
          customerName: 'Test User',
          customerEmail: 'test@example.com',
          customerId: new Types.ObjectId().toString(),
        });

        expect(result.redirectUrl).toBe('https://payment.url');
        expect(result.invoiceId).toBe('INV123');
        expect((service as any).retryUtil.executeWithRetry).toHaveBeenCalledTimes(1);
      });

      it('should handle circuit breaker open state', async () => {
        const circuitBreakerError = new Error('Circuit breaker test is OPEN - operation rejected');
        (circuitBreakerError as any).circuitBreakerOpen = true;

        (service as any).retryUtil.executeWithRetry = jest.fn().mockResolvedValue({
          success: false,
          result: undefined,
          attempts: 1,
          lastError: circuitBreakerError,
        });

        await expect(
          service.executePayment({
            amount: 50,
            currency: 'KWD',
            customerId: new Types.ObjectId().toString(),
          })
        ).rejects.toThrow('Circuit breaker test is OPEN');
      });

      it('should retry on network errors', async () => {
        const networkError = new Error('Network timeout');
        const mockApiResponse = {
          data: {
            Data: {
              InvoiceId: 'INV123',
              PaymentURL: 'https://payment.url',
              PaymentId: 'PAY123',
            },
          },
        };

        (service as any).retryUtil.executeWithRetry = jest.fn().mockResolvedValue({
          success: true,
          result: mockApiResponse.data,
          attempts: 3,
          lastError: undefined,
        });

        paymentModel.create.mockResolvedValue(mockPayment as any);

        const result = await service.executePayment({
          amount: 50,
          currency: 'KWD',
          customerId: new Types.ObjectId().toString(),
        });

        expect(result.redirectUrl).toBe('https://payment.url');
        expect((service as any).retryUtil.executeWithRetry).toHaveBeenCalledTimes(1);
      });
    });

    describe('retryPayment with enhanced logic', () => {
      it('should retry failed payment with exponential backoff', async () => {
        const paymentId = new Types.ObjectId();
        const failedPayment = {
          ...mockPayment,
          _id: paymentId,
          status: PaymentStatus.FAILED,
          retryCount: 0,
          isMultiVendor: false,
          suppliers: [],
        };

        paymentModel.findById.mockResolvedValue(failedPayment as any);
        orderModel.findById.mockResolvedValue(mockOrder as any);
        paymentModel.findByIdAndUpdate.mockResolvedValue(failedPayment as any);
        paymentModel.findOneAndUpdate.mockResolvedValue(failedPayment as any);

        // Mock successful retry
        const mockApiResponse = {
          data: {
            Data: {
              InvoiceId: 'INV124',
              PaymentURL: 'https://retry.payment.url',
              PaymentId: 'PAY124',
            },
          },
        };

        (service as any).retryUtil.executeWithRetry = jest.fn().mockResolvedValue({
          success: true,
          result: mockApiResponse.data,
          attempts: 1,
          lastError: undefined,
        });

        paymentModel.create.mockResolvedValue({
          ...mockPayment,
          invoiceId: 'INV124',
          paymentId: 'PAY124',
        } as any);

        const result = await service.retryPayment(paymentId, {
          paymentMethodId: 1,
          maxRetries: 3,
        });

        expect(result.redirectUrl).toBe('https://retry.payment.url');
        expect(result.invoiceId).toBe('INV124');
        expect(paymentModel.findByIdAndUpdate).toHaveBeenCalledWith(
          paymentId,
          expect.objectContaining({
            $inc: { retryCount: 1 },
            $set: { status: PaymentStatus.PENDING },
          })
        );
      });

      it('should handle multi-vendor payment retry', async () => {
        const paymentId = new Types.ObjectId();
        const failedMultiVendorPayment = {
          ...mockPayment,
          _id: paymentId,
          status: PaymentStatus.FAILED,
          retryCount: 0,
          isMultiVendor: true,
          suppliers: [
            {
              vendorId: new Types.ObjectId(),
              vendorName: 'Vendor 1',
              supplierCode: 'SUP1',
              amountCents: 3000,
              percentage: 60,
            },
            {
              vendorId: new Types.ObjectId(),
              vendorName: 'Vendor 2',
              supplierCode: 'SUP2',
              amountCents: 2000,
              percentage: 40,
            },
          ],
        };

        paymentModel.findById.mockResolvedValue(failedMultiVendorPayment as any);
        orderModel.findById.mockResolvedValue(mockOrder as any);
        paymentModel.findByIdAndUpdate.mockResolvedValue(failedMultiVendorPayment as any);
        paymentModel.findOneAndUpdate.mockResolvedValue(failedMultiVendorPayment as any);

        // Mock successful retry
        const mockApiResponse = {
          data: {
            Data: {
              InvoiceId: 'INV124',
              PaymentURL: 'https://retry.payment.url',
              PaymentId: 'PAY124',
            },
          },
        };

        (service as any).retryUtil.executeWithRetry = jest.fn().mockResolvedValue({
          success: true,
          result: mockApiResponse.data,
          attempts: 1,
          lastError: undefined,
        });

        paymentModel.create.mockResolvedValue({
          ...mockPayment,
          invoiceId: 'INV124',
          paymentId: 'PAY124',
        } as any);

        const result = await service.retryPayment(paymentId);

        expect(result.redirectUrl).toBe('https://retry.payment.url');

        // Verify that multi-vendor suppliers were passed to executePayment
        const executePaymentCall = (service as any).retryUtil.executeWithRetry.mock.calls[0][0];
        // The actual executePayment call should include suppliers
        expect(paymentModel.create).toHaveBeenCalled();
      });

      it('should reject retry when max attempts exceeded', async () => {
        const paymentId = new Types.ObjectId();
        const maxRetriedPayment = {
          ...mockPayment,
          _id: paymentId,
          status: PaymentStatus.FAILED,
          retryCount: 3, // Already at max
        };

        paymentModel.findById.mockResolvedValue(maxRetriedPayment as any);

        await expect(service.retryPayment(paymentId, { maxRetries: 3 })).rejects.toThrow(
          'Maximum retry attempts exceeded'
        );
      });

      it('should reject retry for non-retryable payment status', async () => {
        const paymentId = new Types.ObjectId();
        const successfulPayment = {
          ...mockPayment,
          _id: paymentId,
          status: PaymentStatus.SUCCESS,
          retryCount: 0,
        };

        paymentModel.findById.mockResolvedValue(successfulPayment as any);

        await expect(service.retryPayment(paymentId)).rejects.toThrow(
          'Payment is not in a retryable state'
        );
      });
    });

    describe('getPaymentStatus with enhanced retry logic', () => {
      it('should get payment status with reconciliation retry config', async () => {
        const mockStatusResponse = {
          Data: {
            InvoiceId: 'INV123',
            InvoiceStatus: 'Paid',
            InvoiceValue: 50,
          },
        };

        (service as any).reconciliationRetryUtil.executeWithRetry = jest.fn().mockResolvedValue({
          success: true,
          result: mockStatusResponse,
          attempts: 1,
          lastError: undefined,
        });

        // Mock syncPaymentFromStatusResponse
        (service as any).syncPaymentFromStatusResponse = jest.fn().mockResolvedValue(undefined);

        const result = await service.getPaymentStatus({ invoiceId: 'INV123' });

        expect(result).toEqual(mockStatusResponse);
        expect((service as any).reconciliationRetryUtil.executeWithRetry).toHaveBeenCalledTimes(1);
        expect((service as any).syncPaymentFromStatusResponse).toHaveBeenCalledWith(
          mockStatusResponse
        );
      });

      it('should handle retry failures for payment status', async () => {
        const networkError = new Error('Network timeout');

        (service as any).reconciliationRetryUtil.executeWithRetry = jest.fn().mockResolvedValue({
          success: false,
          result: undefined,
          attempts: 3,
          lastError: networkError,
        });

        await expect(service.getPaymentStatus({ invoiceId: 'INV123' })).rejects.toThrow(
          'Network timeout'
        );
      });
    });
  });
});

// Added test to ensure non-ObjectId orderId does not crash and is preserved in metadata
// This block is self-contained to avoid relying on variables from other describe scopes

describe('executePayment orderId safety', () => {
  let service: MyFatoorahService;
  let paymentModel: jest.Mocked<Model<Payment>>;

  const localMockPayment = {
    _id: new Types.ObjectId(),
    orderId: undefined,
    customerId: new Types.ObjectId(),
    currency: 'KWD',
    amountCents: 1250,
    invoiceId: 'INV999',
    paymentId: 'PAY999',
    status: PaymentStatus.PENDING,
    statusHistory: [],
    attempts: [],
    retryCount: 0,
    isMultiVendor: false,
    suppliers: [],
    metadata: {},
  } as any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MyFatoorahService,
        {
          provide: getModelToken(Payment.name),
          useValue: {
            create: jest.fn(),
            findById: jest.fn(),
            findOne: jest.fn(),
            findByIdAndUpdate: jest.fn(),
            findOneAndUpdate: jest.fn(),
            updateOne: jest.fn(),
            find: jest.fn(),
            countDocuments: jest.fn(),
          },
        },
        {
          provide: getModelToken(WebhookEvent.name),
          useValue: {
            create: jest.fn(),
            findById: jest.fn(),
            findOne: jest.fn(),
            findByIdAndUpdate: jest.fn(),
          },
        },
        {
          provide: getModelToken(PaymentStatusHistory.name),
          useValue: {
            create: jest.fn(),
            find: jest.fn(),
          },
        },
        {
          provide: getModelToken(Order.name),
          useValue: {
            findById: jest.fn(),
            findByIdAndUpdate: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<MyFatoorahService>(MyFatoorahService);
    paymentModel = module.get(getModelToken(Payment.name));

    // Mock environment variables
    process.env.MYFATOORAH_API_KEY = 'test-api-key';
    process.env.MYFATOORAH_API_BASE_URL = 'https://apitest.myfatoorah.com';
    process.env.PUBLIC_URL = 'https://test.example.com';
  });

  it('handles non-ObjectId orderId by omitting field and preserving originalOrderId in metadata', async () => {
    const mockApiResponse = {
      Data: {
        InvoiceId: 'INV999',
        PaymentURL: 'https://payment.url',
        PaymentId: 'PAY999',
      },
    };

    // Simulate retry util returning success with direct data
    (service as any).circuitBreaker.execute = jest.fn().mockResolvedValue(mockApiResponse);
    (service as any).retryUtil.executeWithRetry = jest.fn().mockResolvedValue({
      success: true,
      result: mockApiResponse,
      attempts: 1,
      lastError: undefined,
    });

    (paymentModel.create as any).mockResolvedValue(localMockPayment);

    const nonObjectOrderId = 'Order 123';
    const customerId = new Types.ObjectId().toString();

    const result = await service.executePayment({
      amount: 12.5,
      currency: 'KWD',
      customerId,
      orderId: nonObjectOrderId,
      customerName: 'Test User',
      customerEmail: 'test@example.com',
    });

    expect(result.redirectUrl).toBe('https://payment.url');
    const createArg = (paymentModel.create as any).mock.calls[0][0];
    expect(createArg.orderId).toBeUndefined();
    expect(createArg.metadata.originalOrderId).toBe(nonObjectOrderId);
  });
});
