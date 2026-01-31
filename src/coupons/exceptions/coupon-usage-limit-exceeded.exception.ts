import { HttpException, HttpStatus } from '@nestjs/common';

export class CouponUsageLimitExceededException extends HttpException {
  constructor(message: string = 'Coupon usage limit exceeded', details?: any) {
    super(
      {
        message,
        error: 'Coupon Usage Limit Exceeded',
        statusCode: HttpStatus.BAD_REQUEST,
        details,
      },
      HttpStatus.BAD_REQUEST
    );
  }
}
