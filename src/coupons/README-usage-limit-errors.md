# Coupon Usage Limit Error Handling

## Overview

This implementation adds proper HTTP exception handling for coupon usage limit exceeded scenarios. Instead of returning error responses in the `CouponApplicationResultDto`, the system now throws appropriate HTTP exceptions that are handled by the global exception filter.

## Changes Made

### 1. Custom Exception Class
- **File**: `src/coupons/exceptions/coupon-usage-limit-exceeded.exception.ts`
- **Purpose**: Custom HTTP exception for coupon usage limit exceeded scenarios
- **Features**:
  - Extends `HttpException` with HTTP status 400 (Bad Request)
  - Includes detailed error information (coupon code, limits, usage counts)
  - Supports different limit types (global, per-user, daily)

### 2. Updated Coupon Service
- **File**: `src/coupons/coupons.service.ts`
- **Changes**:
  - Added import for `CouponUsageLimitExceededException`
  - Modified `validateBasicCouponRequirements` to throw exceptions instead of returning error responses
  - Updated global usage limit check to throw exception with detailed information
  - Updated per-user limit check to throw exception with user-specific details

### 3. Updated Validation Utils
- **File**: `src/coupons/utils/coupon-usage-validation.utils.ts`
- **Changes**:
  - Added import for `CouponUsageLimitExceededException`
  - Updated `checkBasicCouponValidity` to throw exception for global usage limits
  - Updated `checkUserSpecificLimits` to throw exceptions for per-user and daily limits
  - All limit checks now throw exceptions with detailed context information

### 4. Updated Controller Documentation
- **File**: `src/coupons/coupons.controller.ts`
- **Changes**:
  - Updated API documentation to reflect that usage limit exceeded errors are now returned as HTTP 400 responses

## Error Types Handled

### 1. Global Usage Limit Exceeded
```typescript
throw new CouponUsageLimitExceededException(
  'Coupon usage limit exceeded',
  {
    couponCode: 'SAVE20',
    maxUsage: 100,
    currentUsage: 100,
    limitType: 'global'
  }
);
```

### 2. Per-User Limit Exceeded
```typescript
throw new CouponUsageLimitExceededException(
  'Personal usage limit exceeded for this coupon',
  {
    couponCode: 'SAVE20',
    perUserLimit: 3,
    currentUserUsage: 3,
    userId: 'user123',
    limitType: 'per-user'
  }
);
```

### 3. Daily Usage Limit Exceeded
```typescript
throw new CouponUsageLimitExceededException(
  'Daily usage limit of 5 exceeded',
  {
    couponCode: 'SAVE20',
    dailyLimit: 5,
    currentDailyUsage: 5,
    userId: 'user123',
    limitType: 'daily'
  }
);
```

## API Response Format

When a coupon usage limit is exceeded, the API will return:

```json
{
  "success": false,
  "message": "Coupon usage limit exceeded",
  "data": []
}
```

With HTTP status code **400 (Bad Request)**.

## Benefits

1. **Consistent Error Handling**: All coupon usage limit errors are now handled consistently through HTTP exceptions
2. **Better API Documentation**: Clear HTTP status codes and error messages
3. **Detailed Error Information**: Exception includes context about which limit was exceeded and current usage
4. **Global Exception Filter**: Leverages existing global exception handling infrastructure
5. **Type Safety**: Custom exception class provides type-safe error handling

## Testing

- Unit tests added in `src/coupons/coupons.service.spec.ts`
- Example usage documented in `src/coupons/examples/usage-limit-error-example.ts`
- Integration with global exception filter verified

## Migration Notes

- **Breaking Change**: The `applyCoupon` method now throws exceptions instead of returning error responses
- **Backward Compatibility**: The global exception filter ensures consistent API response format
- **Client Impact**: Clients should handle HTTP 400 responses for usage limit exceeded scenarios
