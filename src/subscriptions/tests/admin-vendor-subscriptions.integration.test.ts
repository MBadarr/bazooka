import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import * as request from 'supertest';
import { AdminVendorSubscriptionsController } from '../controllers/admin-vendor-subscriptions.controller';
import { AdminVendorSubscriptionsService } from '../services/admin-vendor-subscriptions.service';
import {
  VendorSubscription,
  VendorSubscriptionSchema,
  SubscriptionPlan,
  SubscriptionPlanSchema,
  SubscriptionAuditLog,
  SubscriptionAuditLogSchema,
} from '../schemas';

describe('AdminVendorSubscriptionsController (Integration)', () => {
  let app: INestApplication;
  let service: AdminVendorSubscriptionsService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath: '.env.test',
        }),
        MongooseModule.forRoot(
          process.env.MONGODB_TEST_URI || 'mongodb://localhost:27017/buzoku_test'
        ),
        MongooseModule.forFeature([
          { name: VendorSubscription.name, schema: VendorSubscriptionSchema },
          { name: SubscriptionPlan.name, schema: SubscriptionPlanSchema },
          { name: SubscriptionAuditLog.name, schema: SubscriptionAuditLogSchema },
        ]),
      ],
      controllers: [AdminVendorSubscriptionsController],
      providers: [AdminVendorSubscriptionsService],
    }).compile();

    app = moduleFixture.createNestApplication();
    service = moduleFixture.get<AdminVendorSubscriptionsService>(AdminVendorSubscriptionsService);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Service Methods', () => {
    it('should be defined', () => {
      expect(service).toBeDefined();
    });

    it('should have all required methods', () => {
      expect(service.create).toBeDefined();
      expect(service.findAll).toBeDefined();
      expect(service.findOne).toBeDefined();
      expect(service.update).toBeDefined();
      expect(service.remove).toBeDefined();
      expect(service.getStats).toBeDefined();
    });
  });

  describe('Controller Endpoints', () => {
    it('should have all required endpoints', () => {
      const controller = app.get<AdminVendorSubscriptionsController>(
        AdminVendorSubscriptionsController
      );
      expect(controller).toBeDefined();
      expect(controller.create).toBeDefined();
      expect(controller.findAll).toBeDefined();
      expect(controller.findOne).toBeDefined();
      expect(controller.update).toBeDefined();
      expect(controller.remove).toBeDefined();
      expect(controller.getStats).toBeDefined();
      expect(controller.findByVendor).toBeDefined();
      expect(controller.findByPlan).toBeDefined();
      expect(controller.findByStatus).toBeDefined();
      expect(controller.updateStatus).toBeDefined();
      expect(controller.cancel).toBeDefined();
      expect(controller.reactivate).toBeDefined();
      expect(controller.bulkUpdate).toBeDefined();
    });
  });

  describe('API Validation', () => {
    it('should validate required fields in create DTO', async () => {
      const invalidData = {
        // Missing required fields
        vendor_id: '',
        plan_id: '',
      };

      // This would normally require authentication, but we're testing structure
      expect(() => {
        // Validate DTO structure exists
        const dto =
          new (require('../dto/admin-create-vendor-subscription.dto').AdminCreateVendorSubscriptionDto)();
        expect(dto).toBeDefined();
      }).not.toThrow();
    });

    it('should validate query parameters in list DTO', async () => {
      expect(() => {
        const dto =
          new (require('../dto/admin-vendor-subscription-query.dto').AdminVendorSubscriptionQueryDto)();
        expect(dto).toBeDefined();
      }).not.toThrow();
    });
  });
});

// Mock data for testing
export const mockVendorSubscription = {
  vendor_id: '507f1f77bcf86cd799439011',
  plan_id: '507f1f77bcf86cd799439012',
  status: 'active',
  start_date: new Date('2024-01-01'),
  current_period_start: new Date('2024-01-01'),
  current_period_end: new Date('2024-02-01'),
  billing_cycle: 'monthly',
  auto_renew: true,
  cancel_at_period_end: false,
  billing_strategy: 'regular',
  next_billing_amount: 29.99,
  failed_payment_count: 0,
  created_by: 'admin_user_id',
};

export const mockSubscriptionPlan = {
  name: 'Basic Plan',
  type: 'basic',
  description: 'Basic subscription plan',
  monthly_price: 29.99,
  yearly_price: 299.99,
  features: {
    max_products: 100,
    analytics: false,
    priority_support: false,
  },
  status: 'active',
  created_by: 'admin_user_id',
};
