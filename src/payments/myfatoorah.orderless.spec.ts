import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { MyFatoorahService } from './myfatoorah.service';
import { Payment, PaymentStatus, PaymentStatusHistory, WebhookEvent } from './schemas';
import { Order } from '../orders/schemas';

describe('MyFatoorah orderless payment', () => {
  let paymentService: MyFatoorahService;
  let paymentModel: jest.Mocked<Model<Payment>>;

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

    // Mock environment variables
    process.env.MYFATOORAH_API_KEY = 'test-api-key';
    process.env.MYFATOORAH_API_BASE_URL = 'https://api-test.myfatoorah.com';
    process.env.PUBLIC_URL = 'https://test.example.com';
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should create a payment without orderId when provided customerId and amount', async () => {
    const customerId = new Types.ObjectId().toString();

    const mockPayment = {
      _id: new Types.ObjectId(),
      orderId: undefined,
      customerId: new Types.ObjectId(customerId),
      currency: 'KWD',
      amountCents: 1234,
      status: PaymentStatus.PENDING,
      statusHistory: [],
      attempts: [],
      retryCount: 0,
      isMultiVendor: false,
      suppliers: [],
      metadata: {},
    } as any;

    paymentModel.create.mockResolvedValue(mockPayment);

    // Mock MyFatoorah API response
    (paymentService as any).api = {
      post: jest.fn().mockResolvedValue({
        data: {
          Data: {
            InvoiceId: 'INV001',
            PaymentURL: 'https://payment.url/orderless',
            PaymentId: 'PAY001',
          },
        },
      }),
    } as any;

    const result = await paymentService.executePayment({
      amount: 12.34,
      currency: 'KWD',
      customerId,
      customerName: 'Guest User',
      customerEmail: 'guest@example.com',
      customerMobile: '+96550000000',
      metadata: { test: true },
    });

    expect(result.redirectUrl).toBe('https://payment.url/orderless');
    expect(result.invoiceId).toBe('INV001');
    expect(paymentModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: undefined,
        customerId: new Types.ObjectId(customerId),
        amountCents: 1234,
        status: PaymentStatus.PENDING,
      })
    );
  });
});
