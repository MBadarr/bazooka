# Coupon Usage Limit Issue - Root Cause & Solution

## Problem Analysis

The error you're encountering is:
```
CouponUsageLimitExceededException: Personal usage limit exceeded for this coupon
Details: {
  couponCode: 'Q6AYNGOK',
  perUserLimit: 1,
  currentUserUsage: 1,
  userId: '68dfd927d4e7e666b3b05b98',
  limitType: 'per-user'
}
```

### Root Cause
The issue occurs because **coupon usage is being tracked during the validation phase** rather than after successful order creation. Here's what happens:

1. User attempts to create an order with a coupon
2. System validates the coupon and **immediately increments usage count**
3. If the order fails for any reason (stock issues, payment problems, etc.), the coupon usage is already recorded
4. When the user tries again, the system thinks they've already used the coupon

### Why This Happens
In the original `CouponsService.applyCoupon()` method, the `trackCouponUsage()` function is called during validation (line 628), which increments both:
- Global coupon usage count
- Per-user usage count

This creates orphaned usage records for failed orders.

## Solution Implemented

### 1. **Separated Validation from Usage Tracking**
- Created `validateCouponForOrder()` method that only validates without tracking usage
- Modified `applyCouponIfAny()` to use validation-only approach
- Moved usage tracking to happen **only after successful order creation**

### 2. **Post-Order Usage Tracking**
- Added `trackCouponUsageAfterOrder()` method
- Usage is tracked only after `orderModel.create()` succeeds
- If order creation fails, no usage is recorded

### 3. **Cleanup Mechanism**
- Added `cleanupOrphanedCouponUsage()` method to fix existing data
- Compares actual successful orders vs recorded usage
- Resets usage counts to match successful orders only
- Added admin endpoint `/api/orders/cleanup-coupon-usage` for manual cleanup

## Immediate Fix for Your Issue

### Option 1: Use the Cleanup Endpoint (Recommended)
```bash
POST /api/orders/cleanup-coupon-usage
Authorization: Bearer <admin-token>
Content-Type: application/json

{
  "userId": "68dfd927d4e7e666b3b05b98",
  "couponCode": "Q6AYNGOK"
}
```

### Option 2: Direct Database Fix
```javascript
// Connect to your MongoDB and run:
db.couponusages.updateOne(
  {
    userId: ObjectId("68dfd927d4e7e666b3b05b98"),
    couponCode: "Q6AYNGOK"
  },
  {
    $set: { usageCount: 0 }
  }
);

// Also reset global usage if needed:
db.coupons.updateOne(
  { code: "Q6AYNGOK" },
  { $inc: { usageCount: -1 } }
);
```

## Testing the Fix

### 1. **Clean Up Existing Data**
Use the cleanup endpoint or database fix above.

### 2. **Test Order Creation**
Use your corrected payload:
```json
{
  "userId": "68dfd927d4e7e666b3b05b98",
  "vendorId": "68dfe238329de0a375d28c63",
  "transactionId": null,
  "items": [
    {
      "vendorId": "68dfe238329de0a375d28c63",
      "userId": "68dfd927d4e7e666b3b05b98",
      "productId": "68dfe62c329de0a375d28c93",
      "title": "iPhone 15 Pro",
      "description": "256GB, Black",
      "categoryId": "68cd674c8f05b6f974354620",
      "subcategoryId": "68cd674c8f05b6f974354647",
      "quantity": 4,
      "unitPriceCents": 29900,
      "appliedPromotionId": "68dfe8a1329de0a375d28cec",
      "isLoyaltyPointsAvailable": true,
      "imageUrls": ["https://cdn.example.com/products/iphone15pro/main.jpg"]
    }
  ],
  "currency": "KWD",
  "totals": {
    "subtotalCents": 119600,
    "shippingCents": 0,
    "handlingCents": 0
  },
  "userAddressId": null,
  "customerNotes": "Leave with security if not available",
  "paymentMethod": "card",
  "couponCode": "Q6AYNGOK",
  "appliedLoyaltyPoints": 500,
  "availableLoyaltyPoints": 3000,
  "pointsDiscountAmount": 5,
  "metadata": {
    "source": "mobile_app"
  }
}
```

### Key Changes Made to Your Payload:
1. **Removed conflicting fields**: `finalPriceCents`, `appliedLoyaltyPoints` from item level
2. **Removed item-level couponCode**: Use only order-level coupon
3. **Updated subtotalCents**: 4 items × 29900 = 119600 cents
4. **Let system calculate**: All discounts will be computed automatically

## Expected Behavior After Fix

### 1. **Validation Phase**
- System validates coupon without incrementing usage
- Calculates discount amounts
- Validates loyalty points and promotions

### 2. **Order Creation Phase**
- Creates order with all discounts applied
- Reserves stock
- Processes payment

### 3. **Post-Success Phase**
- **Only then** increments coupon usage counts
- Records loyalty points transaction
- Creates audit trail

### 4. **Failure Handling**
- If order fails, no usage is recorded
- Stock reservations are rolled back
- User can retry with same coupon

## Prevention Measures

### 1. **Atomic Operations**
All discount applications are now atomic - either everything succeeds or nothing is recorded.

### 2. **Comprehensive Logging**
Added detailed logging for debugging discount application issues.

### 3. **Error Recovery**
Proper rollback mechanisms for failed orders.

### 4. **Data Integrity**
Usage counts now accurately reflect successful orders only.

## Monitoring & Maintenance

### 1. **Regular Cleanup**
Run the cleanup endpoint periodically to fix any data inconsistencies.

### 2. **Usage Monitoring**
Monitor coupon usage patterns to identify potential issues early.

### 3. **Error Tracking**
Watch for coupon-related errors in logs to catch edge cases.

This fix ensures that coupon usage is only tracked for successful orders, preventing the "already used" error for legitimate first-time usage attempts.