import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  AppNotification,
  AppNotificationDocument,
  NotificationStatus,
  TargetAudience,
} from './schemas/app-notification.schema';
import { Notification, NotificationDocument } from '../notifications/schemas/notification.schema';
import {
  SystemNotification,
  SystemNotificationDocument,
} from '../notifications/schemas/system-notification.schema';
import { CreateAppNotificationDto } from './dto/create-app-notification.dto';
import { UpdateAppNotificationDto } from './dto/update-app-notification.dto';
import { PaginatedResponse } from './dto/pagination.dto';
import { NotificationsService } from '../notifications/notifications.service';
import {
  RecipientType,
  NotificationType,
  NotificationPriority,
} from '../notifications/schemas/system-notification.schema';
import { google } from 'googleapis';
import axios from 'axios';
import * as path from 'path';

@Injectable()
export class AppNotificationsService {
  private readonly logger = new Logger(AppNotificationsService.name);
  private readonly PROJECT_ID = 'buissness-13bba';
  private readonly SERVICE_ACCOUNT_PATH = path.join(process.cwd(), 'service-account-key.json');

  constructor(
    @InjectModel(AppNotification.name)
    private readonly appNotificationModel: Model<AppNotificationDocument>,
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
    @InjectModel(SystemNotification.name)
    private readonly systemNotificationModel: Model<SystemNotificationDocument>,
    private readonly notificationsService: NotificationsService
  ) {}

  private async sendAdminBroadcastNotificationToClients(
    notification: AppNotification,
    activeUsers: Notification[]
  ): Promise<void> {
    this.logger.log(`Sending admin broadcast notification to ${activeUsers.length} clients`);

    try {
      const promises = activeUsers.map(async (user) => {
        try {
          // Create system notification for the user
          await this.createSystemNotificationForUser(
            user.userId.toString(),
            notification,
            RecipientType.CLIENT,
            NotificationType.ADMIN_BROADCAST_CLIENT
          );
        } catch (error) {
          this.logger.error(
            `Failed to send admin broadcast notification to user ${user.userId}: ${
              error instanceof Error ? error.message : String(error)
            }`
          );
        }

        if (user.deviceToken && user.offersAndPromotions) {
          try {
            // Send push notification
            await this.sendPushNotification(user.deviceToken, notification);
            this.logger.log(
              `Admin broadcast notification sent successfully to user ${user.userId}`
            );
          } catch (error) {
            this.logger.error(
              `Failed to send admin broadcast notification to user ${user.userId}: ${
                error instanceof Error ? error.message : String(error)
              }`
            );
          }
        } else {
          this.logger.warn(
            `Skipping notification for user ${user.userId}: offersAndPromotions=${
              user.offersAndPromotions
            }, deviceToken=${!!user.deviceToken}`
          );
        }
      });

      await Promise.allSettled(promises);
      this.logger.log('Admin broadcast notification process completed');
    } catch (error) {
      this.logger.error('Error in admin broadcast notification process:', error);
    }
  }

  private async sendAdminBroadcastNotificationToVendors(
    notification: AppNotification,
    activeVendors: Notification[]
  ): Promise<void> {
    this.logger.log(`Sending admin broadcast notification to ${activeVendors.length} vendors`);

    try {
      const promises = activeVendors.map(async (vendor) => {
        try {
          // Create system notification for the vendor
          await this.createSystemNotificationForUser(
            vendor.userId.toString(),
            notification,
            RecipientType.VENDOR,
            NotificationType.ADMIN_BROADCAST_VENDOR
          );
          this.logger.log(
            `Admin broadcast notification sent successfully to vendor ${vendor.userId}`
          );
        } catch (error) {
          this.logger.error(
            `Failed to send admin broadcast notification to vendor ${vendor.userId}: ${
              error instanceof Error ? error.message : String(error)
            }`
          );
        }
      });

      await Promise.allSettled(promises);
      this.logger.log('Admin broadcast notification to vendors process completed');
    } catch (error) {
      this.logger.error('Error in admin broadcast notification to vendors process:', error);
    }
  }

  private async createSystemNotificationForUser(
    userId: string,
    notification: AppNotification,
    recipientType: RecipientType = RecipientType.CLIENT,
    notificationType: NotificationType = NotificationType.ADMIN_BROADCAST_CLIENT
  ): Promise<void> {
    try {
      await this.notificationsService.createSystemNotification({
        recipientType,
        recipientId: userId,
        notificationType,
        title: notification.title,
        message: notification.message,
        priority: NotificationPriority.NORMAL,
        metadata: {
          appNotificationId: (notification as AppNotificationDocument)._id?.toString(),
          targetAudience: notification.targetAudience,
          broadcastType: 'admin_broadcast',
        },
      });

      this.logger.log(`System notification created for ${recipientType} ${userId}`);
    } catch (error) {
      this.logger.error(
        `Failed to create system notification for ${recipientType} ${userId}: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }

  async create(
    createAppNotificationDto: CreateAppNotificationDto,
    createdBy?: string
  ): Promise<AppNotification> {
    const notificationData = {
      ...createAppNotificationDto,
      createdBy: createdBy ? new Types.ObjectId(createdBy) : null,
    };

    const notification = new this.appNotificationModel(notificationData);
    return notification.save();
  }

  async findAll(
    page: number = 1,
    perPage: number = 10
  ): Promise<PaginatedResponse<AppNotification>> {
    const skip = (page - 1) * perPage;

    const [data, total, totals] = await Promise.all([
      this.appNotificationModel.find().sort({ createdAt: -1 }).skip(skip).limit(perPage).exec(),
      this.appNotificationModel.countDocuments().exec(),
      this.computeTotals({}),
    ]);

    const totalPages = Math.ceil(total / perPage);

    return {
      data,
      pagination: {
        page,
        perPage,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
        ...totals,
      },
    };
  }

  async findByTargetAudience(
    targetAudience: string,
    page: number = 1,
    perPage: number = 10
  ): Promise<PaginatedResponse<AppNotification>> {
    const skip = (page - 1) * perPage;

    const [data, total, totals] = await Promise.all([
      this.appNotificationModel
        .find({ targetAudience })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(perPage)
        .exec(),
      this.appNotificationModel.countDocuments({ targetAudience }).exec(),
      this.computeTotals({ targetAudience }),
    ]);

    const totalPages = Math.ceil(total / perPage);

    return {
      data,
      pagination: {
        page,
        perPage,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
        ...totals,
      },
    };
  }

  async findByStatus(
    status: NotificationStatus,
    page: number = 1,
    perPage: number = 10
  ): Promise<PaginatedResponse<AppNotification>> {
    const skip = (page - 1) * perPage;

    const [data, total, totals] = await Promise.all([
      this.appNotificationModel
        .find({ status })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(perPage)
        .exec(),
      this.appNotificationModel.countDocuments({ status }).exec(),
      this.computeTotals({ status }),
    ]);

    const totalPages = Math.ceil(total / perPage);

    return {
      data,
      pagination: {
        page,
        perPage,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
        ...totals,
      },
    };
  }

  async findOne(id: string): Promise<AppNotification> {
    const notification = await this.appNotificationModel.findById(id).exec();
    if (!notification) {
      throw new NotFoundException(`App notification with ID ${id} not found`);
    }
    return notification;
  }

  async update(
    id: string,
    updateAppNotificationDto: UpdateAppNotificationDto
  ): Promise<{ notification: AppNotification; activeUsers?: Notification[] }> {
    const updateData = {
      ...updateAppNotificationDto,
    };

    const updatedNotification = await this.appNotificationModel
      .findByIdAndUpdate(id, updateData, { new: true })
      .exec();

    if (!updatedNotification) {
      throw new NotFoundException(`App notification with ID ${id} not found`);
    }

    let activeUsers: Notification[] = [];

    // Check if notification is being sent and handle based on target audience
    if (updatedNotification.status === NotificationStatus.SEND) {
      if (updatedNotification.targetAudience === TargetAudience.CLIENTS) {
        activeUsers = await this.notificationModel.find({ offersAndPromotions: true }).exec();

        // Send admin broadcast notifications to all active users with offers/promotions enabled
        if (activeUsers.length > 0) {
          try {
            await this.sendAdminBroadcastNotificationToClients(updatedNotification, activeUsers);
            this.logger.log(`Admin broadcast notification sent to ${activeUsers.length} clients`);
          } catch (error) {
            this.logger.error('Error sending admin broadcast notification to clients:', error);
          }
        } else {
          this.logger.warn('No active clients found with offers and promotions enabled');
        }
      } else if (updatedNotification.targetAudience === TargetAudience.VENDORS) {
        // Handle vendor notifications
        const activeVendors = await this.notificationModel
          .find({ offersAndPromotions: true })
          .exec();

        if (activeVendors.length > 0) {
          try {
            await this.sendAdminBroadcastNotificationToVendors(updatedNotification, activeVendors);
            this.logger.log(`Admin broadcast notification sent to ${activeVendors.length} vendors`);
          } catch (error) {
            this.logger.error('Error sending admin broadcast notification to vendors:', error);
          }
        } else {
          this.logger.warn('No active vendors found with offers and promotions enabled');
        }
      }
    }

    return {
      notification: updatedNotification,
      activeUsers: activeUsers.length > 0 ? activeUsers : undefined,
    };
  }

  async remove(id: string): Promise<void> {
    const result = await this.appNotificationModel.findByIdAndDelete(id).exec();
    if (!result) {
      throw new NotFoundException(`App notification with ID ${id} not found`);
    }
  }

  async sendNotification(id: string): Promise<AppNotification> {
    const notification = await this.appNotificationModel
      .findByIdAndUpdate(
        id,
        {
          status: NotificationStatus.SEND,
        },
        { new: true }
      )
      .exec();

    if (!notification) {
      throw new NotFoundException(`App notification with ID ${id} not found`);
    }

    return notification;
  }

  async cancelNotification(id: string): Promise<AppNotification> {
    const notification = await this.appNotificationModel
      .findByIdAndUpdate(id, { status: NotificationStatus.CANCEL }, { new: true })
      .exec();

    if (!notification) {
      throw new NotFoundException(`App notification with ID ${id} not found`);
    }

    return notification;
  }

  private async computeTotals(
    baseFilter: Record<string, string | NotificationStatus | TargetAudience>
  ): Promise<{
    totalSent: { total: number; clients: number; vendors: number };
    totaldraft: { total: number; clients: number; vendors: number };
    totalcancel: { total: number; clients: number; vendors: number };
  }> {
    const sentFilter = { ...baseFilter, status: NotificationStatus.SEND };
    const draftFilter = { ...baseFilter, status: NotificationStatus.DRAFT };
    const cancelFilter = { ...baseFilter, status: NotificationStatus.CANCEL };

    const [
      sentTotal,
      sentClients,
      sentVendors,
      draftTotal,
      draftClients,
      draftVendors,
      cancelTotal,
      cancelClients,
      cancelVendors,
    ] = await Promise.all([
      this.appNotificationModel.countDocuments(sentFilter).exec(),
      this.appNotificationModel
        .countDocuments({ ...sentFilter, targetAudience: TargetAudience.CLIENTS })
        .exec(),
      this.appNotificationModel
        .countDocuments({ ...sentFilter, targetAudience: TargetAudience.VENDORS })
        .exec(),
      this.appNotificationModel.countDocuments(draftFilter).exec(),
      this.appNotificationModel
        .countDocuments({ ...draftFilter, targetAudience: TargetAudience.CLIENTS })
        .exec(),
      this.appNotificationModel
        .countDocuments({ ...draftFilter, targetAudience: TargetAudience.VENDORS })
        .exec(),
      this.appNotificationModel.countDocuments(cancelFilter).exec(),
      this.appNotificationModel
        .countDocuments({ ...cancelFilter, targetAudience: TargetAudience.CLIENTS })
        .exec(),
      this.appNotificationModel
        .countDocuments({ ...cancelFilter, targetAudience: TargetAudience.VENDORS })
        .exec(),
    ]);

    return {
      totalSent: { total: sentTotal, clients: sentClients, vendors: sentVendors },
      totaldraft: { total: draftTotal, clients: draftClients, vendors: draftVendors },
      totalcancel: { total: cancelTotal, clients: cancelClients, vendors: cancelVendors },
    };
  }

  private async sendPushNotificationsToUsers(
    notification: AppNotification,
    activeUsers: Notification[]
  ): Promise<void> {
    console.log(`Starting to send push notifications to ${activeUsers.length} users`);

    const promises = activeUsers.map(async (user) => {
      if (user.deviceToken) {
        try {
          await this.sendPushNotification(user.deviceToken, notification);
          console.log(`Push notification sent successfully to user ${user.userId}`);
        } catch (error) {
          console.error(
            `Failed to send push notification to user ${user.userId}: ${
              error instanceof Error ? error.message : String(error)
            }`
          );
        }
      } else {
        console.warn(`No device token found for user ${user.userId}`);
      }
    });

    await Promise.allSettled(promises);
    console.log('Push notification sending process completed');
  }

  private async sendPushNotification(
    registrationToken: string,
    notification: AppNotification
  ): Promise<void> {
    const url = `https://fcm.googleapis.com/v1/projects/${this.PROJECT_ID}/messages:send`;
    const token = await this.getAccessToken();

    const body = {
      message: {
        token: registrationToken,
        notification: {
          title: notification.title,
          body: notification.message,
        },
        data: {
          notificationId: (notification as AppNotificationDocument)._id?.toString() || '',
          type: 'admin_broadcast',
          targetAudience: notification.targetAudience,
        },
        android: {
          priority: 'high',
        },
        apns: {
          headers: {
            'apns-priority': '10',
          },
        },
      },
    };

    const response = await axios.post(url, body, {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    this.logger.log(
      `FCM response for token ${registrationToken}: ${JSON.stringify(response.data)}`
    );
  }

  private async getAccessToken(): Promise<string> {
    const auth = new google.auth.GoogleAuth({
      keyFile: this.SERVICE_ACCOUNT_PATH,
      scopes: ['https://www.googleapis.com/auth/firebase.messaging'],
    });
    const accessToken = await auth.getAccessToken();
    if (!accessToken || typeof accessToken !== 'string') {
      throw new Error('Failed to get access token');
    }
    return accessToken;
  }
}
