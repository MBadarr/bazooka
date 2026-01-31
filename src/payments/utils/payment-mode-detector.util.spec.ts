import { PaymentModeDetector } from './payment-mode-detector.util';
import { Order, OrderStatus } from '../../orders/schemas';
import { Types } from 'mongoose';

describe('PaymentModeDetector', () => {
  type OrderWithId = Order & { _id: Types.ObjectId; createdAt?: Date; updatedAt?: Date };
  let mockOrder: OrderWithId;

  beforeEach(() => {
    mockOrder = {
      _id: new Types.ObjectId(),
      orderNumber: 'ORD-001',
      userId: new Types.ObjectId(),
      userEmail: 'test@example.com',
      currency: 'KWD',
      orderStatus: OrderStatus.CREATED,
      billingAddressId: new Types.ObjectId(),
      billingAddress: {
        fullName: 'Test User',
        addressLine1: '123 Test St',
        city: 'Test City',
        state: 'Test State',
        postalCode: '12345',
        country: 'Test Country',
      },
      totals: {
        subtotalCents: 10000,
        totalDiscountCents: 0,
        totalTaxCents: 0,
        shippingCents: 0,
        handlingCents: 0,
        insuranceCents: 0,
        totalPayableCents: 10000,
      },
      items: [],
      payments: [],
      promotions: [],
      refunds: [],
      childOrderIds: [],
      totalRefundedCents: 0,
      isFraudulent: false,
      requiresManualReview: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  });

  describe('detectPaymentMode', () => {
    it('should detect single vendor order', () => {
      const vendorId = new Types.ObjectId();
      mockOrder.items = [
        {
          vendorId,
          vendorName: 'Vendor 1',
          productId: new Types.ObjectId(),
          title: 'Product 1',
          finalPriceCents: 5000,
          quantity: 1,
          unitPriceCents: 5000,
          lineTotalCents: 5000,
          discountCents: 0,
          totalTaxCents: 0,
          taxes: [],
          variants: [],
          category: {
            categoryId: new Types.ObjectId(),
            name: 'Test Category',
            breadcrumb: [],
          },
          productType: 'physical' as any,
          fulfillmentStatus: 'pending' as any,
          quantityShipped: 0,
          quantityDelivered: 0,
          quantityReturned: 0,
          quantityCancelled: 0,
          reservedQuantity: 0,
          isReturnable: true,
          imageUrls: [],
        },
        {
          vendorId,
          vendorName: 'Vendor 1',
          productId: new Types.ObjectId(),
          title: 'Product 2',
          finalPriceCents: 5000,
          quantity: 1,
          unitPriceCents: 5000,
          lineTotalCents: 5000,
          discountCents: 0,
          totalTaxCents: 0,
          taxes: [],
          variants: [],
          category: {
            categoryId: new Types.ObjectId(),
            name: 'Test Category',
            breadcrumb: [],
          },
          productType: 'physical' as any,
          fulfillmentStatus: 'pending' as any,
          quantityShipped: 0,
          quantityDelivered: 0,
          quantityReturned: 0,
          quantityCancelled: 0,
          reservedQuantity: 0,
          isReturnable: true,
          imageUrls: [],
        },
      ];

      const result = PaymentModeDetector.detectPaymentMode(mockOrder, false);

      expect(result.isMultiVendor).toBe(false);
      expect(result.vendorCount).toBe(1);
      expect(result.vendorIds).toEqual([vendorId.toString()]);
      expect(result.shouldUseMultiVendorProcessing).toBe(false);
      expect(result.reason).toContain('Single vendor order');
    });

    it('should detect multi-vendor order but use simple processing when disabled', () => {
      const vendor1Id = new Types.ObjectId();
      const vendor2Id = new Types.ObjectId();

      mockOrder.items = [
        {
          vendorId: vendor1Id,
          vendorName: 'Vendor 1',
          productId: new Types.ObjectId(),
          title: 'Product 1',
          finalPriceCents: 6000,
          quantity: 1,
          unitPriceCents: 6000,
          lineTotalCents: 6000,
          discountCents: 0,
          totalTaxCents: 0,
          taxes: [],
          variants: [],
          category: {
            categoryId: new Types.ObjectId(),
            name: 'Test Category',
            breadcrumb: [],
          },
          productType: 'physical' as any,
          fulfillmentStatus: 'pending' as any,
          quantityShipped: 0,
          quantityDelivered: 0,
          quantityReturned: 0,
          quantityCancelled: 0,
          reservedQuantity: 0,
          isReturnable: true,
          imageUrls: [],
        },
        {
          vendorId: vendor2Id,
          vendorName: 'Vendor 2',
          productId: new Types.ObjectId(),
          title: 'Product 2',
          finalPriceCents: 4000,
          quantity: 1,
          unitPriceCents: 4000,
          lineTotalCents: 4000,
          discountCents: 0,
          totalTaxCents: 0,
          taxes: [],
          variants: [],
          category: {
            categoryId: new Types.ObjectId(),
            name: 'Test Category',
            breadcrumb: [],
          },
          productType: 'physical' as any,
          fulfillmentStatus: 'pending' as any,
          quantityShipped: 0,
          quantityDelivered: 0,
          quantityReturned: 0,
          quantityCancelled: 0,
          reservedQuantity: 0,
          isReturnable: true,
          imageUrls: [],
        },
      ];

      const result = PaymentModeDetector.detectPaymentMode(mockOrder, false);

      expect(result.isMultiVendor).toBe(true);
      expect(result.vendorCount).toBe(2);
      expect(result.vendorIds).toEqual([vendor1Id.toString(), vendor2Id.toString()]);
      expect(result.shouldUseMultiVendorProcessing).toBe(false);
      expect(result.reason).toContain('multi-vendor processing disabled');
    });

    it('should detect multi-vendor order and use multi-vendor processing when enabled', () => {
      const vendor1Id = new Types.ObjectId();
      const vendor2Id = new Types.ObjectId();

      mockOrder.items = [
        {
          vendorId: vendor1Id,
          vendorName: 'Vendor 1',
          productId: new Types.ObjectId(),
          title: 'Product 1',
          finalPriceCents: 6000,
          quantity: 1,
          unitPriceCents: 6000,
          lineTotalCents: 6000,
          discountCents: 0,
          totalTaxCents: 0,
          taxes: [],
          variants: [],
          category: {
            categoryId: new Types.ObjectId(),
            name: 'Test Category',
            breadcrumb: [],
          },
          productType: 'physical' as any,
          fulfillmentStatus: 'pending' as any,
          quantityShipped: 0,
          quantityDelivered: 0,
          quantityReturned: 0,
          quantityCancelled: 0,
          reservedQuantity: 0,
          isReturnable: true,
          imageUrls: [],
        },
        {
          vendorId: vendor2Id,
          vendorName: 'Vendor 2',
          productId: new Types.ObjectId(),
          title: 'Product 2',
          finalPriceCents: 4000,
          quantity: 1,
          unitPriceCents: 4000,
          lineTotalCents: 4000,
          discountCents: 0,
          totalTaxCents: 0,
          taxes: [],
          variants: [],
          category: {
            categoryId: new Types.ObjectId(),
            name: 'Test Category',
            breadcrumb: [],
          },
          productType: 'physical' as any,
          fulfillmentStatus: 'pending' as any,
          quantityShipped: 0,
          quantityDelivered: 0,
          quantityReturned: 0,
          quantityCancelled: 0,
          reservedQuantity: 0,
          isReturnable: true,
          imageUrls: [],
        },
      ];

      const result = PaymentModeDetector.detectPaymentMode(mockOrder, true);

      expect(result.isMultiVendor).toBe(true);
      expect(result.vendorCount).toBe(2);
      expect(result.vendorIds).toEqual([vendor1Id.toString(), vendor2Id.toString()]);
      expect(result.shouldUseMultiVendorProcessing).toBe(true);
      expect(result.reason).toContain('multi-vendor payment processing');
    });
  });

  describe('calculateVendorAllocations', () => {
    it('should calculate correct vendor allocations', () => {
      const vendor1Id = new Types.ObjectId();
      const vendor2Id = new Types.ObjectId();

      mockOrder.items = [
        {
          vendorId: vendor1Id,
          vendorName: 'Vendor 1',
          finalPriceCents: 6000,
          // ... other required fields
        } as any,
        {
          vendorId: vendor1Id,
          vendorName: 'Vendor 1',
          finalPriceCents: 2000,
          // ... other required fields
        } as any,
        {
          vendorId: vendor2Id,
          vendorName: 'Vendor 2',
          finalPriceCents: 2000,
          // ... other required fields
        } as any,
      ];

      const allocations = PaymentModeDetector.calculateVendorAllocations(mockOrder);

      expect(allocations).toHaveLength(2);

      const vendor1Allocation = allocations.find((a) => a.vendorId === vendor1Id.toString());
      const vendor2Allocation = allocations.find((a) => a.vendorId === vendor2Id.toString());

      expect(vendor1Allocation?.amountCents).toBe(8000);
      expect(vendor1Allocation?.percentage).toBe(80);
      expect(vendor2Allocation?.amountCents).toBe(2000);
      expect(vendor2Allocation?.percentage).toBe(20);
    });

    it('should sort allocations by amount descending', () => {
      const vendor1Id = new Types.ObjectId();
      const vendor2Id = new Types.ObjectId();
      const vendor3Id = new Types.ObjectId();

      mockOrder.items = [
        {
          vendorId: vendor1Id,
          vendorName: 'Vendor 1',
          finalPriceCents: 2000,
          // ... other required fields
        } as any,
        {
          vendorId: vendor2Id,
          vendorName: 'Vendor 2',
          finalPriceCents: 6000,
          // ... other required fields
        } as any,
        {
          vendorId: vendor3Id,
          vendorName: 'Vendor 3',
          finalPriceCents: 2000,
          // ... other required fields
        } as any,
      ];

      const allocations = PaymentModeDetector.calculateVendorAllocations(mockOrder);

      expect(allocations[0].amountCents).toBe(6000); // Vendor 2
      expect(allocations[1].amountCents).toBe(2000); // Vendor 1 or 3
      expect(allocations[2].amountCents).toBe(2000); // Vendor 3 or 1
    });
  });

  describe('validateVendorAllocations', () => {
    it('should validate correct allocations', () => {
      const allocations = [
        {
          vendorId: 'vendor1',
          vendorName: 'Vendor 1',
          supplierCode: 'SUP1',
          amountCents: 6000,
          percentage: 60,
        },
        {
          vendorId: 'vendor2',
          vendorName: 'Vendor 2',
          supplierCode: 'SUP2',
          amountCents: 4000,
          percentage: 40,
        },
      ];

      const validation = PaymentModeDetector.validateVendorAllocations(allocations, 10000);

      expect(validation.isValid).toBe(true);
      expect(validation.discrepancyCents).toBe(0);
      expect(validation.errors).toHaveLength(0);
    });

    it('should detect amount discrepancies', () => {
      const allocations = [
        {
          vendorId: 'vendor1',
          vendorName: 'Vendor 1',
          supplierCode: 'SUP1',
          amountCents: 6000,
          percentage: 60,
        },
        {
          vendorId: 'vendor2',
          vendorName: 'Vendor 2',
          supplierCode: 'SUP2',
          amountCents: 3000, // Should be 4000
          percentage: 40,
        },
      ];

      const validation = PaymentModeDetector.validateVendorAllocations(allocations, 10000);

      expect(validation.isValid).toBe(false);
      expect(validation.discrepancyCents).toBe(1000);
      expect(validation.errors).toContainEqual(
        expect.stringContaining('does not match expected amount')
      );
    });

    it('should detect negative amounts', () => {
      const allocations = [
        {
          vendorId: 'vendor1',
          vendorName: 'Vendor 1',
          supplierCode: 'SUP1',
          amountCents: -1000,
          percentage: -10,
        },
      ];

      const validation = PaymentModeDetector.validateVendorAllocations(allocations, 1000);

      expect(validation.isValid).toBe(false);
      expect(validation.errors).toContainEqual(expect.stringContaining('negative amounts'));
    });

    it('should detect duplicate vendor IDs', () => {
      const allocations = [
        {
          vendorId: 'vendor1',
          vendorName: 'Vendor 1',
          supplierCode: 'SUP1',
          amountCents: 5000,
          percentage: 50,
        },
        {
          vendorId: 'vendor1', // Duplicate
          vendorName: 'Vendor 1',
          supplierCode: 'SUP2',
          amountCents: 5000,
          percentage: 50,
        },
      ];

      const validation = PaymentModeDetector.validateVendorAllocations(allocations, 10000);

      expect(validation.isValid).toBe(false);
      expect(validation.errors).toContainEqual(expect.stringContaining('duplicate vendor IDs'));
    });
  });

  describe('adjustVendorAllocations', () => {
    it('should adjust allocations to match target total', () => {
      const allocations = [
        {
          vendorId: 'vendor1',
          vendorName: 'Vendor 1',
          supplierCode: 'SUP1',
          amountCents: 6001, // 1 cent over
          percentage: 60,
        },
        {
          vendorId: 'vendor2',
          vendorName: 'Vendor 2',
          supplierCode: 'SUP2',
          amountCents: 4000,
          percentage: 40,
        },
      ];

      const adjusted = PaymentModeDetector.adjustVendorAllocations(allocations, 10000);

      const totalAdjusted = adjusted.reduce((sum, a) => sum + a.amountCents, 0);
      expect(totalAdjusted).toBe(10000);
      expect(adjusted[0].amountCents).toBe(6000); // Adjusted down by 1 cent
    });

    it('should handle empty allocations', () => {
      const allocations: any[] = [];
      const adjusted = PaymentModeDetector.adjustVendorAllocations(allocations, 10000);
      expect(adjusted).toEqual([]);
    });
  });
});
