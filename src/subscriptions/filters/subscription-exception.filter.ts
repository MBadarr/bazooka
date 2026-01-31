import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { SubscriptionErrorLoggerService } from '../services/subscription-error-logger.service';

@Catch()
export class SubscriptionExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(SubscriptionExceptionFilter.name);

  constructor(private readonly errorLogger: SubscriptionErrorLoggerService) {}

  async catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let code = 'INTERNAL_SERVER_ERROR';
    let details: any = null;

    // Extract error information
    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const responseObj = exceptionResponse as any;
        message = responseObj.message || exception.message;
        code = responseObj.code || 'HTTP_EXCEPTION';
        details = responseObj.details || null;
      } else {
        message = exceptionResponse as string;
      }
    } else if (exception instanceof Error) {
      message = exception.message;
      code = 'UNHANDLED_ERROR';
    }

    // Log the error with context
    const errorContext = {
      subscriptionId: request.params?.id || request.params?.subscriptionId,
      vendorId: request.params?.vendorId || (request as any).user?.id,
      userId: (request as any).user?.id,
      endpoint: request.url,
      method: request.method,
      userAgent: request.headers['user-agent'],
      ipAddress: this.getClientIp(request),
      requestId: request.headers['x-request-id'] as string,
      sessionId: (request as any).sessionID,
    };

    if (exception instanceof Error) {
      await this.errorLogger.logError(
        exception,
        errorContext,
        status >= 500 ? 'critical' : 'medium'
      );
    }

    // Prepare standardized error response
    const errorResponse = {
      success: false,
      message,
      error: {
        code,
        statusCode: status,
        timestamp: new Date().toISOString(),
        path: request.url,
        method: request.method,
        ...(details && { details }),
      },
    };

    // Log for debugging (but not sensitive information)
    this.logger.error(`Subscription API Error: ${status} ${message}`, {
      path: request.url,
      method: request.method,
      code,
      userId: (request as any).user?.id,
    });

    response.status(status).json(errorResponse);
  }

  private getClientIp(request: Request): string {
    const xff = request.headers['x-forwarded-for'];
    const xReal = request.headers['x-real-ip'];

    const forwarded = Array.isArray(xff) ? xff[0] : xff;
    const real = Array.isArray(xReal) ? xReal[0] : xReal;

    const response =
      forwarded?.split(',')[0]?.trim() ||
      real ||
      request.socket?.remoteAddress ||
      (Array.isArray(request.ip) ? request.ip[0] : request.ip) ||
      'unknown';

    return response;
  }
}
