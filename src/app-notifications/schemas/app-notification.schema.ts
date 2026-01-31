import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type AppNotificationDocument = HydratedDocument<AppNotification>;

export enum TargetAudience {
  CLIENTS = 'clients',
  VENDORS = 'vendors',
}

export enum NotificationStatus {
  DRAFT = 'draft',
  SEND = 'send',
  CANCEL = 'cancel',
}

@Schema({
  collection: 'app_notifications',
  timestamps: true,
  versionKey: false,
})
export class AppNotification {
  @Prop({ type: String, required: true, trim: true })
  title!: string;

  @Prop({ type: String, trim: true })
  arabicTitle!: string;

  @Prop({ type: String, required: true, trim: true })
  message!: string;

  @Prop({ type: String, trim: true })
  arabicMessage!: string;

  @Prop({
    type: String,
    required: true,
    enum: Object.values(TargetAudience),
    index: true,
  })
  targetAudience!: TargetAudience;

  @Prop({
    type: String,
    required: true,
    enum: Object.values(NotificationStatus),
    default: NotificationStatus.DRAFT,
    index: true,
  })
  status!: NotificationStatus;

  // Optional: Reference to the user who created this notification
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'users', default: null })
  createdBy?: Types.ObjectId | null;
}

export const AppNotificationSchema = SchemaFactory.createForClass(AppNotification);

// Indexes for better query performance
AppNotificationSchema.index({ targetAudience: 1, status: 1 });
AppNotificationSchema.index({ createdAt: -1 });

AppNotificationSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret: any) => {
    if (ret._id != null) {
      ret.id = ret._id.toString();
    }
    delete ret._id;
    return ret;
  },
});
