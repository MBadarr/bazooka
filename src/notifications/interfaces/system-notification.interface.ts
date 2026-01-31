import { Types } from 'mongoose';
import {
  RecipientType,
  NotificationType,
  NotificationPriority,
} from '../schemas/system-notification.schema';

export interface ISystemNotification {
  id?: string;
  recipientType: RecipientType;
  recipientId: Types.ObjectId;
  notificationType: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  readAt?: Date | null;
  relatedOrderId?: Types.ObjectId | null;
  relatedProductId?: Types.ObjectId | null;
  relatedKycId?: Types.ObjectId | null;
  relatedUserId?: Types.ObjectId | null;
  relatedSubscriptionId?: Types.ObjectId | null;
  relatedInvoiceId?: Types.ObjectId | null;
  metadata?: Record<string, unknown>;
  priority: NotificationPriority;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ICreateSystemNotification {
  recipientType: RecipientType;
  recipientId: Types.ObjectId;
  notificationType: NotificationType;
  title: string;
  message: string;
  relatedOrderId?: Types.ObjectId | null;
  relatedProductId?: Types.ObjectId | null;
  relatedKycId?: Types.ObjectId | null;
  relatedUserId?: Types.ObjectId | null;
  relatedSubscriptionId?: Types.ObjectId | null;
  relatedInvoiceId?: Types.ObjectId | null;
  metadata?: Record<string, unknown>;
  priority?: NotificationPriority;
}

export interface INotificationFilters {
  recipientType: RecipientType;
  recipientId: Types.ObjectId;
  isRead?: boolean;
  notificationType?: NotificationType;
  page?: number;
  pageSize?: number;
}

export interface IPaginatedNotifications {
  notifications: ISystemNotification[];
  total: number;
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}
