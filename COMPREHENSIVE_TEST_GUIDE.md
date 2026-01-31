# Comprehensive Order Testing Guide

## Test Scenarios Overview

I've created 6 comprehensive test payloads to validate all discount system functionality:

### 1. **All Discounts Combined** (`test-payload-1-all-discounts.json`)
**Purpose**: Test promotion + coupon + loyalty points together
**Expected Results**:
- Promotion discount applied (if promotion exists)
- 30% coupon discount (300 KWD on 1000 KWD)
- 5 KWD loyalty points discount (500 points)
- Final total: ~645 KWD (after all discounts)

### 2. **Coupon Only** (`test-payload-2-coupon-only.json`)
**Purpose**: Test coupon discount in isolation
**Expected Results**:
- 30% coupon discount (150 KWD on 500 KWD)
- Final total: 350 KWD
- No promotion or loyalty discounts

### 3. **Loyalty Points Only** (`test-payload-3-loyalty-only.json`)
**Purpose**: Test loyalty points discount in isolation
**Expected Results**:
- 10 KWD loyalty points discount (1000 points)
- Final total: 240 KWD (250 - 10)
- No promotion or coupon discounts

### 4. **Promotion Only** (`test-payload-4-promotion-only.json`)
**Purpose**: Test promotion discount in isolation
**Expected Results**:
- Promotion discount applied (based on promotion configuration)
- Final total: varies based on promotion percentage
- No coupon or loyalty discounts

### 5. **No Discounts** (`test-payload-5-no-discounts.json`)
**Purpose**: Test baseline order without any discounts
**Expected Results**:
- No discounts applied
- Final total: 250 KWD (original price)
- All discount fields should be 0 or null

### 6. **Multiple Items** (`test-payload-6-multiple-items.json`)
**Purpose**: Test discount distribution across multiple items
**Expected Results**:
- Discounts proportionally distributed to items
- Each item shows its share of the discount
- Total discounts match order-level calculations

## Testing Instructions

### Prerequisites
1. **Reset coupon usage** (if needed):
```javascript
db.coupons.updateOne({ code: "TUYZL87J" }, { $set: { usageCount: 0 } });
db.couponusages.deleteMany({ couponCode: "TUYZL87J", userId: ObjectId("68dfd927d4e7e666b3b05b98") });
```

2. **Ensure user has loyalty points**:
```javascript
db.userpoints.updateOne(
  { userId: "68dfd927d4e7e666b3b05b98" },
  { $set: { totalPoints: 3000 } },
  { upsert: true }
);
```

3. **Verify promotion exists** (optional):
```javascript
db.promotions.findOne({ _id: ObjectId("68dfe8a1329de0a375d28cec") });
```

### Test Execution

For each test payload, make a POST request to `/api/orders`:

```bash
curl -X 'POST' \
  'https://your-domain:3000/api/orders' \
  -H 'accept: */*' \
  -H 'Authorization: Bearer YOUR_JWT_TOKEN' \
  -H 'Content-Type: application/json' \
  -d @test-payload-1-all-discounts.json
```

### Expected Response Structure

Each test should return a response with proper discount attribution:

```json
{
  "success": true,
  "data": [{
    "orderNumber": "BZ-YYYYMMDD-XXXXX",
    "items": [{
      "appliedPromotionId": "68dfe8a1329de0a375d28cec",
      "promotionDiscountedPrice": 5000,
      "couponCode": "TUYZL87J",
      "couponDiscountedPrice": 15000,
      "appliedLoyaltyPoints": 500,
      "appliedGiftLoyaltyPointsAmount": 2500,
      "unitPriceAmount": 250,
      "finalPriceAmount": 227.5
    }],
    "totals": {
      "subtotalAmount": 1000,
      "totalDiscountAmount": 355,
      "totalPayableAmount": 645
    },
    "loyalty": {
      "usedPoints": 500,
      "pointsDiscountAmount": 5
    }
  }]
}
```

## Validation Checklist

### ✅ **For Each Test**:
1. **Order Creation**: Order created successfully without errors
2. **Discount Application**: Appropriate discounts applied based on test case
3. **Attribution**: Discounts properly attributed to items
4. **Totals**: Order totals match expected calculations
5. **Logging**: Console shows detailed discount breakdown
6. **Database**: Points deducted, coupon usage tracked

### ✅ **Specific Validations**:

**Test 1 (All Discounts)**:
- [ ] Promotion discount > 0 (if promotion exists)
- [ ] Coupon discount = 30% of subtotal
- [ ] Loyalty discount = 5 KWD
- [ ] All discounts attributed to items
- [ ] User points reduced by 500
- [ ] Coupon usage incremented

**Test 2 (Coupon Only)**:
- [ ] Only coupon discount applied
- [ ] Promotion and loyalty fields are 0/null
- [ ] 30% discount correctly calculated

**Test 3 (Loyalty Only)**:
- [ ] Only loyalty discount applied
- [ ] 1000 points = 10 KWD discount
- [ ] User points reduced by 1000

**Test 4 (Promotion Only)**:
- [ ] Only promotion discount applied (if promotion exists)
- [ ] Other discount fields are 0/null

**Test 5 (No Discounts)**:
- [ ] No discounts applied
- [ ] Final total = original total
- [ ] All discount fields are 0/null

**Test 6 (Multiple Items)**:
- [ ] Discounts distributed proportionally
- [ ] Each item shows correct discount share
- [ ] Total item discounts = order discount

## Debugging

### Console Logs to Monitor:
1. **Promotion Validation**: Check if promotion exists and is applicable
2. **Coupon Application**: Verify coupon validation and discount calculation
3. **Loyalty Points**: Monitor points validation and deduction
4. **Discount Distribution**: Check proportional distribution to items
5. **Order Creation**: Final discount summary

### Common Issues:
1. **Promotion Not Found**: Check if promotion ID exists in database
2. **Insufficient Points**: Verify user has enough loyalty points
3. **Coupon Already Used**: Reset coupon usage if needed
4. **Attribution Missing**: Check if discount distribution is working

## Success Criteria

All tests should:
- ✅ Create orders successfully
- ✅ Apply appropriate discounts
- ✅ Show proper attribution in response
- ✅ Update database correctly (points, coupon usage)
- ✅ Provide detailed logging for debugging

This comprehensive testing will validate that the discount system works correctly for all scenarios and combinations.