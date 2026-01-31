import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { MyFatoorahService } from './myfatoorah.service';
import { Payment, PaymentStatus, PaymentStatusHistory, WebhookEvent } from './schemas';
import { Order, OrderStatus } from '../orders/schemas';

describe('MyFatoorah Payment Integration', () => {
  let paymentService: MyFatoorahService;
  let paymentModel: jest.Mocked<Model<Payment>>;
  let orderModel: jest.Mocked<Model<Order>>;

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
            find: jest.fn(),
            countDocuments: jest.fn(),
          },
        },
        {
          provide: getModelToken(WebhookEvent.name),
          useValue: {
            create: jest.fn(),
            findByIdAndUpdate: jest.fn(),
          },
        },
        {
          provide: getModelToken(PaymentStatusHistory.name),
          useValue: {
            create: jest.fn(),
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

    paymentService = module.get<MyFatoorahService>(MyFatoorahService);
    paymentModel = module.get(getModelToken(Payment.name));
    orderModel = module.get(getModelToken(Order.name));

    // Mock environment variables
    process.env.MYFATOORAH_API_KEY = 'test-api-key';
    process.env.MYFATOORAH_API_BASE_URL = 'https://api-test.myfatoorah.com';
    process.env.PUBLIC_URL = 'https://test.example.com';
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Order-Payment Integration Flow', () => {
    it('should create payment from order and update order status on success', async () => {
      // Mock order retrieval
      orderModel.findById.mockResolvedValue(mockOrder as any);
      paymentModel.findOne.mockResolvedValue(null); // No existing payment

      // Mock payment creation
      const mockPayment = {
        _id: new Types.ObjectId(),
        orderId: mockOrder._id,
        customerId: mockOrder.userId,
        currency: 'KWD',
        amountCents: 5000,
        status: PaymentStatus.PENDING,
        statusHistory: [],
        attempts: [],
        retryCount: 0,
        isMultiVendor: false,
        suppliers: [],
        metadata: {},
      };
      paymentModel.create.mockResolvedValue(mockPayment as any);

      // Mock MyFatoorah API response
      (paymentService as any).api = {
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

      // Create payment from order
      const result = await paymentService.createPaymentFromOrder(mockOrder._id.toString());

      expect(result.redirectUrl).toBe('https://payment.url');
      expect(result.invoiceId).toBe('INV123');
      expect(paymentModel.create).toHaveBeenCalledWith(
        expect.objectContaining({
          orderId: mockOrder._id,
          customerId: mockOrder.userId,
          amountCents: 5000,
          currency: 'KWD',
          status: PaymentStatus.PENDING,
        })
      );
    });

    it('should handle multi-vendor order payment splitting', async () => {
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
      paymentModel.create.mockResolvedValue({
        _id: new Types.ObjectId(),
        orderId: multiVendorOrder._id,
        isMultiVendor: true,
        suppliers: [],
      } as any);

      const mockAxiosInstance = {
        post: jest.fn().mockResolvedValue({
          data: {
            Data: {
              InvoiceId: 'INV124',
              PaymentURL: 'https://payment.url/multi',
              PaymentId: 'PAY124',
            },
          },
        }),
      };
      (paymentService as any).api = mockAxiosInstance;

      const result = await paymentService.createPaymentFromOrder(multiVendorOrder._id.toString(), {
        enableMultipleVendors: true,
      });

      expect(result.redirectUrl).toBe('https://payment.url/multi');
      expect(mockAxiosInstance.post).toHaveBeenCalledWith(
        '/v2/ExecutePayment',
        expect.objectContaining({
          Suppliers: expect.any(Array),
        })
      );
    });

    it('should update order status when payment status changes', async () => {
      const paymentId = new Types.ObjectId();
      const payment = {
        _id: paymentId,
        orderId: mockOrder._id,
        customerId: mockOrder.userId,
        status: PaymentStatus.PENDING,
        amountCents: 5000,
        currency: 'KWD',
      };

      paymentModel.findById.mockResolvedValue(payment as any);
      paymentModel.findByIdAndUpdate.mockResolvedValue(payment as any);
      orderModel.findById.mockResolvedValue({
        ...mockOrder,
        orderStatus: OrderStatus.CREATED,
      } as any);
      orderModel.findByIdAndUpdate.mockResolvedValue(mockOrder as any);

      // Mock payment history creation
      (paymentService as any).paymentHistoryModel = {
        create: jest.fn().mockResolvedValue({}),
      };

      await paymentService.syncPaymentStatus(paymentId, PaymentStatus.SUCCESS, 'webhook' as any, {
        reason: 'Payment completed',
      });

      expect(paymentModel.findByIdAndUpdate).toHaveBeenCalledWith(
        paymentId,
        expect.objectContaining({
          status: PaymentStatus.SUCCESS,
          paidAt: expect.any(Date),
        })
      );

      expect(orderModel.findByIdAndUpdate).toHaveBeenCalledWith(mockOrder._id, {
        $set: { orderStatus: OrderStatus.CONFIRMED, paidAt: expect.any(Date) },
      });
    });
  });

  describe('Payment History and Analytics', () => {
    it('should retrieve customer payment history with order details', async () => {
      const customerId = new Types.ObjectId().toString();
      const mockPayments = [
        {
          _id: new Types.ObjectId(),
          orderId: mockOrder._id,
          customerId: new Types.ObjectId(customerId),
          status: PaymentStatus.SUCCESS,
          amountCents: 5000,
          currency: 'KWD',
        },
      ];

      paymentModel.find.mockReturnValue({
        populate: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue(mockPayments),
      } as any);
      paymentModel.countDocuments.mockResolvedValue(1);

      const result = await paymentService.getCustomerPaymentHistory(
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

    it('should retrieve vendor payment history for multi-vendor orders', async () => {
      const vendorId = new Types.ObjectId().toString();
      const mockPayments = [
        {
          _id: new Types.ObjectId(),
          orderId: mockOrder._id,
          isMultiVendor: true,
          suppliers: [
            {
              vendorId: new Types.ObjectId(vendorId),
              amountCents: 3000,
              supplierCode: vendorId,
            },
          ],
          status: PaymentStatus.SUCCESS,
          amountCents: 5000,
          currency: 'KWD',
        },
      ];

      paymentModel.find.mockReturnValue({
        populate: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue(mockPayments),
      } as any);
      paymentModel.countDocuments.mockResolvedValue(1);

      const result = await paymentService.getVendorPaymentHistory(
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
});
