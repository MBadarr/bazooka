import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AppNotificationsService } from './app-notifications.service';
import { AppNotificationsController } from './app-notifications.controller';
import { AppNotification, AppNotificationSchema } from './schemas/app-notification.schema';
import { Notification, NotificationSchema } from '../notifications/schemas/notification.schema';
import {
  SystemNotification,
  SystemNotificationSchema,
} from '../notifications/schemas/system-notification.schema';
import { NotificationsService } from '../notifications/notifications.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AppNotification.name, schema: AppNotificationSchema },
      { name: Notification.name, schema: NotificationSchema },
      { name: SystemNotification.name, schema: SystemNotificationSchema },
    ]),
  ],
  controllers: [AppNotificationsController],
  providers: [AppNotificationsService, NotificationsService],
  exports: [AppNotificationsService],
})
export class AppNotificationsModule {}
