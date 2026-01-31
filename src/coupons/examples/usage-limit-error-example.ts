/**
 * Integration Test Example: Coupon Usage Limit Exceeded Error Handling
 *
 * This demonstrates how the new error handling works when coupon usage limits are exceeded.
 * The system now throws proper HTTP exceptions instead of returning error responses.
 */

import { CouponUsageLimitExceededException } from '../exceptions/coupon-usage-limit-exceeded.exception';

// Example of how the error will be handled by the global exception filter
function demonstrateErrorHandling() {
  try {
    // Simulate a scenario where coupon usage limit is exceeded
    throw new CouponUsageLimitExceededException('Coupon usage limit exceeded', {
      couponCode: 'SAVE20',
      maxUsage: 100,
      currentUsage: 100,
      limitType: 'global',
    });
  } catch (error: unknown) {
    if (error instanceof CouponUsageLimitExceededException) {
      console.log('Error caught:', error.message);
      console.log('Status Code:', error.getStatus());
      console.log('Response Body:', error.getResponse());

      // The global exception filter will return:
      // {
      //   "success": false,
      //   "message": "Coupon usage limit exceeded",
      //   "data": []
      // }
      // with HTTP status 400 (Bad Request)
    }
  }
}

// Example API response when usage limit is exceeded:
const exampleApiResponse = {
  success: false,
  message: 'Coupon usage limit exceeded',
  data: [],
};

// Example with detailed error information:
const exampleDetailedResponse = {
  success: false,
  message: 'Personal usage limit exceeded for this coupon',
  data: [],
  // Additional details would be available in the exception details
  details: {
    couponCode: 'SAVE20',
    perUserLimit: 3,
    currentUserUsage: 3,
    userId: 'user123',
    limitType: 'per-user',
  },
};

export { demonstrateErrorHandling, exampleApiResponse, exampleDetailedResponse };
