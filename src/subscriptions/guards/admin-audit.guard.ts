import { CanActivate, ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  SubscriptionAuditLog,
  SubscriptionAuditLogDocument,
} from '../schemas/subscription-audit-log.schema';

@Injectable()
export class AdminAuditGuard implements CanActivate {
  private readonly logger = new Logger(AdminAuditGuard.name);

  constructor(
    @InjectModel(SubscriptionAuditLog.name)
    private auditLogModel: Model<SubscriptionAuditLogDocument>
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;
    const method = request.method;
    const url = request.url;
    const params = request.params;
    const body = request.body;

    // Only audit admin and sub-admin actions
    if (!user?.roles?.includes('admin') && !user?.roles?.includes('sub_admin')) {
      return true;
    }

    // Determine audit action based on HTTP method and endpoint
    const action = this.determineAuditAction(method, url);

    if (!action) {
      return true; // No auditing needed for this action
    }

    // Extract relevant IDs from params
    const subscriptionId = params.id || params.subscriptionId || params.subscription_id;
    const vendorId = params.vendorId || body?.vendor_id;

    try {
      // Create audit log entry
      await this.auditLogModel.create({
        action,
        description: this.generateDescription(method, url, action, user),
        subscription_id: subscriptionId || null,
        vendor_id: vendorId || user.id, // Use admin/sub-admin user ID if no vendor_id provided
        performed_by: user.id,
        source: user?.roles?.includes('admin') ? 'admin' : 'sub_admin',
        ip_address: this.getClientIp(request),
        user_agent: request.headers['user-agent'] || null,
        session_id:
          request.sessionID ||
          `session_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
        request_id:
          request.headers['x-request-id'] ||
          `req_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
        success: true, // Will be updated by interceptor if needed
        metadata: {
          endpoint: url,
          params: params,
          request_method: method,
          request_body: this.sanitizeRequestBody(body),
        },
      });

      return true;
    } catch (error) {
      this.logger.error('Failed to create audit log entry:', error);
      // Don't block the request if audit logging fails
      return true;
    }
  }

  private determineAuditAction(method: string, url: string): string | null {
    // Subscription plan management
    if (url.includes('/subscription-plans')) {
      switch (method) {
        case 'POST':
          return 'admin_action';
        case 'PUT':
        case 'PATCH':
          return 'admin_action';
        case 'DELETE':
          return 'admin_action';
        default:
          return null; // GET requests don't need auditing
      }
    }

    // Subscription management
    if (url.includes('/subscriptions')) {
      switch (method) {
        case 'POST':
          if (url.includes('/cancel')) {
            return 'subscription_canceled';
          }
          if (url.includes('/reactivate')) {
            return 'subscription_reactivated';
          }
          return 'subscription_created';
        case 'PUT':
        case 'PATCH':
          return 'admin_action';
        default:
          return null;
      }
    }

    // Invoice management
    if (url.includes('/invoices')) {
      if (method === 'POST' && url.includes('/refund')) {
        return 'invoice_refunded';
      }
      if (method === 'POST' && url.includes('/manual')) {
        return 'invoice_created';
      }
      return null;
    }

    return null;
  }

  private getClientIp(request: any): string {
    return (
      request.headers['x-forwarded-for']?.split(',')[0] ||
      request.headers['x-real-ip'] ||
      request.connection?.remoteAddress ||
      request.socket?.remoteAddress ||
      request.ip ||
      'unknown'
    );
  }

  private generateDescription(method: string, url: string, action: string, user?: any): string {
    const actor = user?.roles?.includes('admin') ? 'Admin' : 'Sub-admin';
    
    if (url.includes('/subscription-plans')) {
      switch (method) {
        case 'POST':
          return `${actor} created a new subscription plan`;
        case 'PUT':
        case 'PATCH':
          return `${actor} updated subscription plan`;
        case 'DELETE':
          return `${actor} deleted subscription plan`;
        default:
          return `${actor} performed ${action} on subscription plan`;
      }
    }

    if (url.includes('/subscriptions')) {
      switch (method) {
        case 'POST':
          if (url.includes('/cancel')) {
            return `${actor} canceled subscription`;
          }
          if (url.includes('/reactivate')) {
            return `${actor} reactivated subscription`;
          }
          return `${actor} created subscription`;
        case 'PUT':
        case 'PATCH':
          return `${actor} updated subscription`;
        default:
          return `${actor} performed ${action} on subscription`;
      }
    }

    return `${actor} performed ${action}`;
  }

  private sanitizeRequestBody(body: any): any {
    if (!body || typeof body !== 'object') {
      return body;
    }

    // Remove sensitive fields from audit logs
    const sensitiveFields = [
      'password',
      'token',
      'secret',
      'key',
      'authorization',
      'credit_card',
      'cvv',
      'card_number',
    ];

    const sanitized = { ...body };

    for (const field of sensitiveFields) {
      if (sanitized[field]) {
        sanitized[field] = '[REDACTED]';
      }
    }

    return sanitized;
  }
}
