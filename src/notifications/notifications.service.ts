import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { toObjectId, toObjectIds } from '../common/utils/objectid.util';
import { Notification, NotificationDocument } from './schemas/notification.schema';
import {
  SystemNotification,
  SystemNotificationDocument,
  NotificationPriority,
} from './schemas/system-notification.schema';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { CreateSystemNotificationDto } from './dto/create-system-notification.dto';
import { GetNotificationsDto } from './dto/get-notifications.dto';
import { MarkNotificationsAsReadDto } from './dto/mark-notifications-read.dto';
import { GetUnreadCountDto } from './dto/unread-count.dto';
import {
  ICreateSystemNotification,
  IPaginatedNotifications,
} from './interfaces/system-notification.interface';

export type NotificationUpdates = Partial<
  Pick<Notification, 'offersAndPromotions' | 'ordersStatus' | 'deviceToken'>
>;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
    @InjectModel(SystemNotification.name)
    private readonly systemNotificationModel: Model<SystemNotificationDocument>
  ) {}

  async getUserNotifications(userId: string) {
    const objectId = toObjectId(userId, 'userId');
    let doc = await this.notificationModel.findOne({ userId: objectId }).exec();
    if (!doc) {
      doc = await this.notificationModel.create({ userId: objectId });
    }
    return {
      userId: doc.userId.toString(),
      offersAndPromotions: doc.offersAndPromotions,
      ordersStatus: doc.ordersStatus,
      deviceToken: doc.deviceToken,
    };
  }

  async getUsersOrderStatusNotification() {
    try {
      return await this.notificationModel.find({ ordersStatus: true }).exec();
    } catch (error) {
      throw new NotFoundException('Unable to fetch order status notifications');
    }
  }

  async updateUserNotifications(userId: string, updates: NotificationUpdates) {
    const objectId = toObjectId(userId, 'userId');
    const updated = await this.notificationModel
      .findOneAndUpdate({ userId: objectId }, { $set: { ...updates } }, { new: true, upsert: true })
      .exec();

    if (!updated) throw new NotFoundException('Unable to update notifications');
    return {
      userId: updated.userId.toString(),
      offersAndPromotions: updated.offersAndPromotions,
      ordersStatus: updated.ordersStatus,
      deviceToken: updated.deviceToken,
    };
  }

  async createNotification(userId: string, createNotificationDto: CreateNotificationDto) {
    const { offersAndPromotions = true, ordersStatus = true, deviceToken } = createNotificationDto;

    // Check if notification record already exists for this user
    const existingNotification = await this.notificationModel
      .findOne({ userId: toObjectId(userId, 'userId') })
      .exec();

    if (existingNotification) {
      throw new ConflictException('Notification preferences already exist for this user');
    }

    const notificationData = {
      userId: toObjectId(userId, 'userId'),
      offersAndPromotions,
      ordersStatus,
      deviceToken,
    };

    const created = await this.notificationModel.create(notificationData);

    return {
      userId: created.userId.toString(),
      offersAndPromotions: created.offersAndPromotions,
      ordersStatus: created.ordersStatus,
      deviceToken: created.deviceToken,
    };
  }

  // System Notification Methods

  /**
   * Create a system notification for a specific recipient
   * @param createNotificationDto - Notification data
   * @returns Created notification with ID and timestamp
   */
  async createSystemNotification(createNotificationDto: CreateSystemNotificationDto) {
    try {
      this.logger.log(
        `Creating system notification for ${createNotificationDto.recipientType}:${createNotificationDto.recipientId}`
      );

      // Validate recipient ID format
      if (!Types.ObjectId.isValid(createNotificationDto.recipientId)) {
        throw new BadRequestException('Invalid recipient ID format');
      }

      // Convert string IDs to ObjectIds for related entities
      const notificationData: ICreateSystemNotification = {
        recipientType: createNotificationDto.recipientType,
        recipientId: toObjectId(createNotificationDto.recipientId, 'recipientId'),
        notificationType: createNotificationDto.notificationType,
        title: createNotificationDto.title.trim(),
        message: createNotificationDto.message.trim(),
        metadata: createNotificationDto.metadata || {},
        priority: createNotificationDto.priority ?? NotificationPriority.NORMAL,
      };

      // Add related entity IDs if provided
      if (createNotificationDto.relatedOrderId) {
        if (!Types.ObjectId.isValid(createNotificationDto.relatedOrderId)) {
          throw new BadRequestException('Invalid related order ID format');
        }
        notificationData.relatedOrderId = toObjectId(
          createNotificationDto.relatedOrderId,
          'relatedOrderId'
        );
      }

      if (createNotificationDto.relatedProductId) {
        if (!Types.ObjectId.isValid(createNotificationDto.relatedProductId)) {
          throw new BadRequestException('Invalid related product ID format');
        }
        notificationData.relatedProductId = toObjectId(
          createNotificationDto.relatedProductId,
          'relatedProductId'
        );
      }

      if (createNotificationDto.relatedKycId) {
        if (!Types.ObjectId.isValid(createNotificationDto.relatedKycId)) {
          throw new BadRequestException('Invalid related KYC ID format');
        }
        notificationData.relatedKycId = toObjectId(
          createNotificationDto.relatedKycId,
          'relatedKycId'
        );
      }

      if (createNotificationDto.relatedUserId) {
        if (!Types.ObjectId.isValid(createNotificationDto.relatedUserId)) {
          throw new BadRequestException('Invalid related user ID format');
        }
        notificationData.relatedUserId = toObjectId(
          createNotificationDto.relatedUserId,
          'relatedUserId'
        );
      }

      if (createNotificationDto.relatedSubscriptionId) {
        if (!Types.ObjectId.isValid(createNotificationDto.relatedSubscriptionId)) {
          throw new BadRequestException('Invalid related subscription ID format');
        }
        notificationData.relatedSubscriptionId = toObjectId(
          createNotificationDto.relatedSubscriptionId,
          'relatedSubscriptionId'
        );
      }

      if (createNotificationDto.relatedInvoiceId) {
        if (!Types.ObjectId.isValid(createNotificationDto.relatedInvoiceId)) {
          throw new BadRequestException('Invalid related invoice ID format');
        }
        notificationData.relatedInvoiceId = toObjectId(
          createNotificationDto.relatedInvoiceId,
          'relatedInvoiceId'
        );
      }

      const created = await this.systemNotificationModel.create(notificationData);

      this.logger.log(`System notification created successfully with ID: ${created._id}`);

      return {
        id: created._id.toString(),
        createdAt:
          (created as SystemNotificationDocument & { createdAt?: Date }).createdAt?.toISOString() ||
          new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error(
        `Failed to create system notification: ${(error as Error).message}`,
        (error as Error).stack
      );

      if (error instanceof BadRequestException) {
        throw error;
      }

      throw new BadRequestException('Failed to create system notification');
    }
  }

  /**
   * Create multiple system notifications in batch
   * @param notifications - Array of notification data
   * @returns Array of created notification IDs and timestamps
   */
  async createSystemNotificationsBatch(notifications: CreateSystemNotificationDto[]) {
    try {
      this.logger.log(`Creating batch of ${notifications.length} system notifications`);

      if (notifications.length === 0) {
        throw new BadRequestException('Notification array cannot be empty');
      }

      if (notifications.length > 100) {
        throw new BadRequestException('Cannot create more than 100 notifications at once');
      }

      const notificationData: ICreateSystemNotification[] = notifications.map((dto) => {
        // Validate recipient ID format
        if (!Types.ObjectId.isValid(dto.recipientId)) {
          throw new BadRequestException(`Invalid recipient ID format: ${dto.recipientId}`);
        }

        const data: ICreateSystemNotification = {
          recipientType: dto.recipientType,
          recipientId: toObjectId(dto.recipientId, 'recipientId'),
          notificationType: dto.notificationType,
          title: dto.title.trim(),
          message: dto.message.trim(),
          metadata: dto.metadata || {},
          priority: dto.priority ?? NotificationPriority.NORMAL,
        };

        // Add related entity IDs if provided
        if (dto.relatedOrderId) {
          if (!Types.ObjectId.isValid(dto.relatedOrderId)) {
            throw new BadRequestException(`Invalid related order ID format: ${dto.relatedOrderId}`);
          }
          data.relatedOrderId = toObjectId(dto.relatedOrderId, 'relatedOrderId');
        }

        if (dto.relatedProductId) {
          if (!Types.ObjectId.isValid(dto.relatedProductId)) {
            throw new BadRequestException(
              `Invalid related product ID format: ${dto.relatedProductId}`
            );
          }
          data.relatedProductId = toObjectId(dto.relatedProductId, 'relatedProductId');
        }

        if (dto.relatedKycId) {
          if (!Types.ObjectId.isValid(dto.relatedKycId)) {
            throw new BadRequestException(`Invalid related KYC ID format: ${dto.relatedKycId}`);
          }
          data.relatedKycId = toObjectId(dto.relatedKycId, 'relatedKycId');
        }

        if (dto.relatedUserId) {
          if (!Types.ObjectId.isValid(dto.relatedUserId)) {
            throw new BadRequestException(`Invalid related user ID format: ${dto.relatedUserId}`);
          }
          data.relatedUserId = toObjectId(dto.relatedUserId, 'relatedUserId');
        }

        if (dto.relatedSubscriptionId) {
          if (!Types.ObjectId.isValid(dto.relatedSubscriptionId)) {
            throw new BadRequestException(
              `Invalid related subscription ID format: ${dto.relatedSubscriptionId}`
            );
          }
          data.relatedSubscriptionId = toObjectId(
            dto.relatedSubscriptionId,
            'relatedSubscriptionId'
          );
        }

        if (dto.relatedInvoiceId) {
          if (!Types.ObjectId.isValid(dto.relatedInvoiceId)) {
            throw new BadRequestException(
              `Invalid related invoice ID format: ${dto.relatedInvoiceId}`
            );
          }
          data.relatedInvoiceId = toObjectId(dto.relatedInvoiceId, 'relatedInvoiceId');
        }

        return data;
      });

      const created = await this.systemNotificationModel.insertMany(notificationData);

      this.logger.log(`Batch created ${created.length} system notifications successfully`);

      return created.map((notification) => ({
        id: notification._id.toString(),
        createdAt:
          (
            notification as SystemNotificationDocument & { createdAt?: Date }
          ).createdAt?.toISOString() || new Date().toISOString(),
      }));
    } catch (error) {
      this.logger.error(
        `Failed to create system notifications batch: ${(error as Error).message}`,
        (error as Error).stack
      );

      if (error instanceof BadRequestException) {
        throw error;
      }

      throw new BadRequestException('Failed to create system notifications batch');
    }
  }

  /**
   * Get notifications for a recipient with pagination and filtering
   * @param getNotificationsDto - Query parameters for filtering and pagination
   * @returns Paginated notifications with metadata
   */
  async getNotifications(
    getNotificationsDto: GetNotificationsDto
  ): Promise<IPaginatedNotifications> {
    try {
      this.logger.log(
        `Getting notifications for ${getNotificationsDto.recipient_type}:${getNotificationsDto.recipient_id}`
      );

      // Validate recipient ID format
      if (!Types.ObjectId.isValid(getNotificationsDto.recipient_id)) {
        throw new BadRequestException('Invalid recipient ID format');
      }

      const recipientId = toObjectId(getNotificationsDto.recipient_id, 'recipient_id');
      const page = getNotificationsDto.page || 1;
      const pageSize = getNotificationsDto.page_size || 20;
      const skip = (page - 1) * pageSize;

      // Build filter query
      const filter: Record<string, unknown> = {
        recipientType: getNotificationsDto.recipient_type,
        recipientId: recipientId,
      };

      // Add optional filters
      if (getNotificationsDto.is_read !== undefined) {
        // Ensure boolean value is properly set
        filter.isRead = Boolean(getNotificationsDto.is_read);
        this.logger.debug(
          `Filtering by read status: ${filter.isRead} for ${getNotificationsDto.recipient_type}:${getNotificationsDto.recipient_id}`
        );
      }

      if (getNotificationsDto.notification_type) {
        filter.notificationType = getNotificationsDto.notification_type;
      }

      this.logger.debug(`Query filter: ${JSON.stringify(filter)}`);

      // Get total count for pagination
      const total = await this.systemNotificationModel.countDocuments(filter).exec();

      // Get notifications with pagination, sorted by creation date (newest first)
      const notifications = await this.systemNotificationModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .exec();

      // Calculate pagination metadata
      const totalPages = Math.ceil(total / pageSize);
      const hasNext = page < totalPages;
      const hasPrev = page > 1;

      // Transform notifications to interface format
      const transformedNotifications = notifications.map((notification) => ({
        id: notification._id.toString(),
        recipientType: notification.recipientType,
        recipientId: notification.recipientId,
        notificationType: notification.notificationType,
        title: notification.title,
        message: notification.message,
        isRead: notification.isRead,
        readAt: notification.readAt,
        relatedOrderId: notification.relatedOrderId,
        relatedProductId: notification.relatedProductId,
        relatedKycId: notification.relatedKycId,
        relatedUserId: notification.relatedUserId,
        metadata: notification.metadata,
        priority: notification.priority,
        createdAt: (notification as SystemNotificationDocument & { createdAt?: Date }).createdAt,
        updatedAt: (notification as SystemNotificationDocument & { updatedAt?: Date }).updatedAt,
      }));

      this.logger.log(
        `Retrieved ${notifications.length} notifications (page ${page}/${totalPages})`
      );

      return {
        notifications: transformedNotifications,
        total,
        pagination: {
          page,
          pageSize,
          total,
          totalPages,
          hasNext,
          hasPrev,
        },
      };
    } catch (error) {
      this.logger.error(
        `Failed to get notifications: ${(error as Error).message}`,
        (error as Error).stack
      );

      if (error instanceof BadRequestException) {
        throw error;
      }

      throw new BadRequestException('Failed to retrieve notifications');
    }
  }

  /**
   * Mark multiple notifications as read for a specific recipient
   * @param markReadDto - Notification IDs and recipient information
   * @returns Array of updated notification IDs with read timestamps
   */
  async markNotificationsAsRead(markReadDto: MarkNotificationsAsReadDto) {
    try {
      this.logger.log(
        `Marking ${markReadDto.notification_ids.length} notifications as read for ${markReadDto.recipient_type}:${markReadDto.recipient_id}`
      );

      // Validate recipient ID format
      if (!Types.ObjectId.isValid(markReadDto.recipient_id)) {
        throw new BadRequestException('Invalid recipient ID format');
      }

      // Validate notification IDs format
      const invalidIds = markReadDto.notification_ids.filter((id) => !Types.ObjectId.isValid(id));
      if (invalidIds.length > 0) {
        throw new BadRequestException(`Invalid notification ID format: ${invalidIds.join(', ')}`);
      }

      const recipientId = toObjectId(markReadDto.recipient_id, 'recipient_id');
      const notificationIds = toObjectIds(markReadDto.notification_ids, 'notification_ids');
      const readAt = new Date();

      // Build filter to ensure user can only mark their own notifications
      const filter = {
        _id: { $in: notificationIds },
        recipientType: markReadDto.recipient_type,
        recipientId: recipientId,
        isRead: false, // Only update notifications that are not already read
      };

      // Update notifications atomically
      const updateResult = await this.systemNotificationModel
        .updateMany(filter, {
          $set: {
            isRead: true,
            readAt: readAt,
          },
        })
        .exec();

      this.logger.log(`Successfully marked ${updateResult.modifiedCount} notifications as read`);

      // Get the updated notifications to return their IDs and read timestamps
      const updatedNotifications = await this.systemNotificationModel
        .find({
          _id: { $in: notificationIds },
          recipientType: markReadDto.recipient_type,
          recipientId: recipientId,
          isRead: true,
        })
        .select('_id readAt')
        .exec();

      // Check if any notifications were not found or not owned by the user
      const foundIds = updatedNotifications.map((n) => n._id.toString());
      const notFoundIds = markReadDto.notification_ids.filter((id) => !foundIds.includes(id));

      if (notFoundIds.length > 0) {
        this.logger.warn(
          `Some notifications were not found or not owned by user: ${notFoundIds.join(', ')}`
        );
      }

      return {
        updated_notifications: updatedNotifications.map((notification) => ({
          id: notification._id.toString(),
          read_at: notification.readAt?.toISOString() || readAt.toISOString(),
        })),
      };
    } catch (error) {
      this.logger.error(
        `Failed to mark notifications as read: ${(error as Error).message}`,
        (error as Error).stack
      );

      if (error instanceof BadRequestException) {
        throw error;
      }

      throw new BadRequestException('Failed to mark notifications as read');
    }
  }

  /**
   * Get unread notification count for a specific recipient
   * @param getUnreadCountDto - Recipient information
   * @returns Unread notification count
   */
  async getUnreadCount(getUnreadCountDto: GetUnreadCountDto) {
    try {
      this.logger.log(
        `Getting unread count for ${getUnreadCountDto.recipient_type}:${getUnreadCountDto.recipient_id}`
      );

      // Validate recipient ID format
      if (!Types.ObjectId.isValid(getUnreadCountDto.recipient_id)) {
        throw new BadRequestException('Invalid recipient ID format');
      }

      const recipientId = toObjectId(getUnreadCountDto.recipient_id, 'recipient_id');

      // Count unread notifications for the recipient
      const unreadCount = await this.systemNotificationModel
        .countDocuments({
          recipientType: getUnreadCountDto.recipient_type,
          recipientId: recipientId,
          isRead: false,
        })
        .exec();

      this.logger.log(
        `Found ${unreadCount} unread notifications for ${getUnreadCountDto.recipient_type}:${getUnreadCountDto.recipient_id}`
      );

      return {
        unread_count: unreadCount,
        recipient_type: getUnreadCountDto.recipient_type,
        recipient_id: getUnreadCountDto.recipient_id,
      };
    } catch (error) {
      this.logger.error(
        `Failed to get unread count: ${(error as Error).message}`,
        (error as Error).stack
      );

      if (error instanceof BadRequestException) {
        throw error;
      }

      throw new BadRequestException('Failed to get unread notification count');
    }
  }
}
