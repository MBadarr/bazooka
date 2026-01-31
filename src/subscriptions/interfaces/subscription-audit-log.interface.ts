import { Document } from 'mongoose';
import { AuditAction } from '../enums';

export interface ISubscriptionAuditLog {
  subscription_id?: string;
  vendor_id: string;
  action: AuditAction;
  description: string;
  old_values?: Record<string, any>;
  new_values?: Record<string, any>;
  performed_by?: string;
  ip_address?: string;
  user_agent?: string;
  metadata?: Record<string, any>;
  createdAt: Date;
}

export interface ISubscriptionAuditLogDocument extends ISubscriptionAuditLog, Document {}
