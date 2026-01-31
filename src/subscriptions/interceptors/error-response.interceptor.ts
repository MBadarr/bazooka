import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { SubscriptionErrorLoggerService } from '../services/subscription-error-logger.service';

@Injectable()
export class ErrorResponseInterceptor implements NestInterceptor {
  private readonly logger = new Logger(ErrorResponseInterceptor.name);

  constructor(private readonly errorLogger: SubscriptionErrorLoggerService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();

    return next.handle().pipe(
      catchError((error) => {
        // Extract context information
        const errorContext = {
          subscriptionId: request.params?.id || request.params?.subscriptionId,
          vendorId: request.params?.vendorId || request.user?.id,
          userId: request.user?.id,
          endpoint: request.url,
          method: request.method,
          userAgent: request.headers['user-agent'],
          ipAddress: this.getClientIp(request),
          requestId: request.headers['x-request-id'] as string,
          sessionId: request.sessionID,
        };

        // Log the error based on its type
        if (error instanceof Error) {
          const severity = this.determineSeverity(error, request);
          this.errorLogger.logError(error, errorContext, severity);
        }

        // Transform certain errors to more user-friendly messages
        const transformedError = this.transformError(error);

        return throwError(() => transformedError);
      })
    );
  }

  private determineSeverity(error: Error, request: any): 'low' | 'medium' | 'high' | 'critical' {
    // Critical errors
    if (error.message.includes('database') || error.message.includes('connection')) {
      return 'critical';
    }

    // High severity for payment and billing errors
    if (
      request.url.includes('/checkout') ||
      request.url.includes('/payment') ||
      request.url.includes('/billing') ||
      error.message.includes('payment') ||
      error.message.includes('billing')
    ) {
      return 'high';
    }

    // Medium severity for subscription operations
    if (request.url.includes('/subscription') || error.message.includes('subscription')) {
      return 'medium';
    }

    return 'low';
  }

  private transformError(error: any): HttpException {
    // If it's already an HttpException, return as is
    if (error instanceof HttpException) {
      return error;
    }

    // Transform common errors to user-friendly messages
    if (error.name === 'ValidationError') {
      return new HttpException(
        {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input data',
          details: error.message,
        },
        HttpStatus.BAD_REQUEST
      );
    }

    if (error.name === 'CastError') {
      return new HttpException(
        {
          code: 'INVALID_ID',
          message: 'Invalid ID format',
          details: error.message,
        },
        HttpStatus.BAD_REQUEST
      );
    }

    if (error.name === 'MongoError' || error.name === 'MongoServerError') {
      return new HttpException(
        {
          code: 'DATABASE_ERROR',
          message: 'Database operation failed',
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }

    // Default to internal server error for unknown errors
    return new HttpException(
      {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
      },
      HttpStatus.INTERNAL_SERVER_ERROR
    );
  }

  private getClientIp(request: any): string {
    return (
      request.headers['x-forwarded-for']?.split(',')[0] ||
      request.headers['x-real-ip'] ||
      request.socket?.remoteAddress ||
      request.ip ||
      'unknown'
    );
  }
}
