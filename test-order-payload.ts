// Test payload for order creation with all discount types
export const testOrderPayload = {
  "userId": "65f1c2a0e6a4e5b1a1c3d5e7",
  "vendorId": "65f1c2a0e6a4e5b1a1c3d5e8", 
  "transactionId": "TXN-1234567890",
  "items": [
    {
      "vendorId": "65f1c2a0e6a4e5b1a1c3d5e8",
      "userId": "65f1c2a0e6a4e5b1a1c3d5e7",
      "productId": "66aa22bb33cc44dd55ee66ff",
      "title": "iPhone 15 Pro",
      "description": "256GB, Black",
      "categoryId": "66aa22bb33cc44dd55ee6601",
      "subcategoryId": "66aa22bb33cc44dd55ee6602",
      "quantity": 1,
      "unitPriceCents": 29900, // 299.00 KWD
      "appliedPromotionId": "66aa22bb33cc44dd55ee6610",
      "couponCode": "WELCOME10", // Item-level coupon (optional)
      "isLoyaltyPointsAvailable": true,
      "imageUrls": [
        "https://cdn.example.com/products/iphone15pro/main.jpg"
      ]
    }
  ],
  "currency": "KWD",
  "totals": {
    "subtotalCents": 29900, // System will recalculate
    "shippingCents": 0,
    "handlingCents": 0
  },
  "userAddressId": "66aa22bb33cc44dd55ee6603",
  "customerNotes": "Leave with security if not available",
  "paymentMethod": "card",
  "couponCode": "WELCOME10", // Order-level coupon
  "appliedLoyaltyPoints": 100, // 100 points = 1 KWD discount
  "availableLoyaltyPoints": 10000,
  "pointsDiscountAmount": 1, // 1 KWD discount from loyalty points
  "metadata": {
    "source": "mobile_app"
  }
};

// Expected calculation flow:
// 1. Original price: 299.00 KWD (29900 cents)
// 2. Promotion discount: Applied based on promotion configuration
// 3. Coupon discount: Applied based on WELCOME10 coupon configuration  
// 4. Loyalty points discount: 100 points = 1.00 KWD (100 cents)
// 5. Tax: Applied to discounted amount (if enabled)
// 6. Final total: Original - Promotion - Coupon - Loyalty + Tax

// Test scenarios to validate:
export const testScenarios = [
  {
    name: "All discounts applied",
    description: "Order with promotion, coupon, and loyalty points",
    payload: testOrderPayload,
    expectedBehavior: [
      "Promotion validation and application",
      "Coupon validation and application", 
      "Loyalty points validation and deduction",
      "Proper discount stacking order",
      "Accurate final total calculation"
    ]
  },
  {
    name: "Invalid promotion",
    description: "Order with non-existent promotion ID",
    payload: {
      ...testOrderPayload,
      items: [{
        ...testOrderPayload.items[0],
        appliedPromotionId: "invalid-promotion-id"
      }]
    },
    expectedBehavior: [
      "Promotion validation failure",
      "BadRequestException thrown",
      "Clear error message about invalid promotion"
    ]
  },
  {
    name: "Insufficient loyalty points",
    description: "Order requesting more points than available",
    payload: {
      ...testOrderPayload,
      appliedLoyaltyPoints: 15000, // More than available (10000)
      pointsDiscountAmount: 150
    },
    expectedBehavior: [
      "Loyalty points validation failure",
      "BadRequestException thrown", 
      "Clear error message about insufficient points"
    ]
  },
  {
    name: "Invalid coupon",
    description: "Order with expired or invalid coupon",
    payload: {
      ...testOrderPayload,
      couponCode: "EXPIRED_COUPON"
    },
    expectedBehavior: [
      "Coupon validation failure",
      "BadRequestException thrown",
      "Clear error message about invalid coupon"
    ]
  }
];

// Mock data that should exist for successful test:
export const requiredMockData = {
  user: {
    _id: "65f1c2a0e6a4e5b1a1c3d5e7",
    loyaltyPoints: {
      totalPoints: 10000,
      totalEarned: 15000,
      totalRedeemed: 5000
    }
  },
  vendor: {
    _id: "65f1c2a0e6a4e5b1a1c3d5e8",
    title: "Tech Store",
    status: "active"
  },
  product: {
    _id: "66aa22bb33cc44dd55ee66ff",
    title: "iPhone 15 Pro",
    productPrice: 299.00,
    totalStock: 10,
    isActive: true,
    categoryId: "66aa22bb33cc44dd55ee6601",
    subCategoryId: "66aa22bb33cc44dd55ee6602"
  },
  promotion: {
    _id: "66aa22bb33cc44dd55ee6610",
    title: "Flash Sale",
    discountType: "PERCENTAGE",
    discountValue: 10, // 10% discount
    isActive: true,
    promotionStartAt: new Date(Date.now() - 86400000), // Started yesterday
    promotionEndAt: new Date(Date.now() + 86400000), // Ends tomorrow
    vendorId: "65f1c2a0e6a4e5b1a1c3d5e8",
    targets: [{
      targetType: "PRODUCT",
      targetId: "66aa22bb33cc44dd55ee66ff"
    }]
  },
  coupon: {
    code: "WELCOME10",
    type: "PERCENTAGE_DISCOUNT",
    discount: 10, // 10% discount
    isActive: true,
    validFrom: new Date(Date.now() - 86400000),
    validTo: new Date(Date.now() + 86400000),
    minOrderValue: 0,
    maxUsage: 1000,
    usageCount: 50,
    perUserLimit: 5
  }
};

// Expected final calculation example:
// Original: 299.00 KWD
// Promotion (10%): -29.90 KWD  
// Coupon (10% on remaining): -26.91 KWD
// Loyalty (100 points): -1.00 KWD
// Final: ~241.19 KWD (before tax)