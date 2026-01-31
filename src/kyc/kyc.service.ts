import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Kyc, KycDocument, KycStatus } from './schemas/kyc.schema';
import { Vendor, VendorDocument, VendorStatus } from '../vendors/schemas/vendor.schema';
import { CreateKycDto } from './dto/create-kyc.dto';
import { UpdateKycDto } from './dto/update-kyc.dto';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import { VendorInfoHelper } from '../common/helpers/vendor-info.helper';
import { UserInfoHelper } from '../common/helpers/user-info.helper';
import { AdminKycConfigurationDocument } from '../admin-kyc-configurations';
import {
  KycDocuments,
  KycDocumentsDocument,
  KycDocumentsStatus,
} from '../kyc-documents/schemas/kyc-documents.schema';
import { NotificationsService } from '../notifications/notifications.service';
import {
  RecipientType,
  NotificationType,
  NotificationPriority,
} from '../notifications/schemas/system-notification.schema';
import { UserRole } from '../users/schemas/user.enums';

@Injectable()
export class KycService {
  private readonly logger = new Logger(KycService.name);

  constructor(
    @InjectModel(Kyc.name) private readonly kycModel: Model<KycDocument>,
    @InjectModel(Vendor.name) private readonly vendorModel: Model<VendorDocument>,
    @InjectModel(Product.name) private readonly productModel: Model<ProductDocument>,
    @InjectModel('admin_kyc_configurations')
    private readonly adminKycConfigModel: Model<AdminKycConfigurationDocument>,
    @InjectModel(KycDocuments.name) private readonly kycDocumentsModel: Model<KycDocumentsDocument>,
    private readonly vendorInfoHelper: VendorInfoHelper,
    private readonly userInfoHelper: UserInfoHelper,
    private readonly notificationsService: NotificationsService
  ) {}

  /**
   * Get all admin and sub-admin user IDs for system notifications
   */
  private async getAdminUserIds(): Promise<string[]> {
    try {
      // Import User model dynamically to avoid circular dependency
      const userModel = this.kycModel.db.model('User');

      const adminUsers = await userModel
        .find({
          roles: { $in: [UserRole.ADMIN, UserRole.SUB_ADMIN] },
          status: 'active',
        })
        .select('_id')
        .exec();

      return adminUsers.map((user) => user._id.toString());
    } catch (error) {
      this.logger.error('Failed to get admin user IDs for notifications:', error);
      return [];
    }
  }

  /**
   * Create system notifications for all admin users
   */
  private async createAdminNotifications(notificationData: {
    notificationType: NotificationType;
    title: string;
    message: string;
    relatedKycId?: string;
    relatedUserId?: string;
    metadata?: Record<string, unknown>;
    priority?: NotificationPriority;
  }): Promise<void> {
    try {
      const adminIds = await this.getAdminUserIds();

      if (adminIds.length === 0) {
        this.logger.warn('No admin users found for system notification');
        return;
      }

      const notifications = adminIds.map((adminId) => ({
        recipientType: RecipientType.ADMIN,
        recipientId: adminId,
        notificationType: notificationData.notificationType,
        title: notificationData.title,
        message: notificationData.message,
        relatedKycId: notificationData.relatedKycId,
        relatedUserId: notificationData.relatedUserId,
        metadata: notificationData.metadata || {},
        priority: notificationData.priority || NotificationPriority.NORMAL,
      }));

      await this.notificationsService.createSystemNotificationsBatch(notifications);
    } catch (error) {
      this.logger.error('Failed to create admin notifications:', error);
    }
  }

  /**
   * Create notification for vendor about KYC approval
   */
  private async createVendorKycApprovalNotification(
    userId: string,
    kycStatus: KycStatus
  ): Promise<void> {
    try {
      if (kycStatus !== KycStatus.APPROVED) {
        return; // Only notify on approval
      }

      await this.notificationsService.createSystemNotification({
        recipientType: RecipientType.VENDOR,
        recipientId: userId,
        notificationType: NotificationType.KYC_APPROVED,
        title: 'KYC Approved',
        message:
          'Your KYC verification has been approved. You can now start selling on the platform.',
        relatedUserId: userId,
        metadata: {
          kycStatus: kycStatus,
          approvalDate: new Date().toISOString(),
        },
        priority: NotificationPriority.HIGH,
      });
    } catch (error) {
      this.logger.warn('Failed to create vendor KYC approval notification:', error);
    }
  }

  /**
   * Append both vendor and user information to a response object
   * @param response - The response object to append info to
   * @param userId - The user ID to fetch vendor and user info for
   * @returns Promise<any> - Response object with vendorInfo and userInfo appended
   */
  private async appendVendorAndUserInfo(response: any, userId: string): Promise<any> {
    // Find vendor by userId
    const vendor = await this.vendorModel.findOne({ userId }).exec();
    const vendorId = vendor?._id?.toString();

    const [vendorInfo, userInfo] = await Promise.all([
      vendorId ? this.vendorInfoHelper.getVendorInfo(vendorId) : null,
      this.userInfoHelper.getUserInfo(userId),
    ]);

    return {
      ...response,
      vendorInfo: vendorInfo,
      userInfo: userInfo,
    };
  }

  /**
   * Append both vendor and user information to multiple response objects
   * @param responses - Array of response objects to append info to
   * @returns Promise<any[]> - Array of response objects with vendorInfo and userInfo appended
   */
  private async appendVendorAndUserInfoToMultiple(responses: any[]): Promise<any[]> {
    const userIds = responses
      .map((response) => response.userId)
      .filter((id, index, self) => id && self.indexOf(id) === index);

    // Get all vendors for these users and add vendorId to responses
    const vendors = await this.vendorModel.find({ userId: { $in: userIds } }).exec();
    const vendorMap = new Map();
    vendors.forEach((vendor) => {
      vendorMap.set(vendor.userId.toString(), vendor._id.toString());
    });

    // Add vendorId to each response temporarily
    const responsesWithVendorId = responses.map((response) => ({
      ...response,
      vendorId: vendorMap.get(response.userId?.toString()) || null,
    }));

    const [vendorInfoMap, userInfoMap] = await Promise.all([
      this.vendorInfoHelper.appendVendorInfoToMultipleResponses(responsesWithVendorId, 'vendorId'),
      this.userInfoHelper.appendUserInfoToMultipleResponses(responses, 'userId'),
    ]);

    // Combine both vendor and user info
    return responses.map((response, index) => ({
      ...response,
      vendorInfo: vendorInfoMap[index]?.vendorInfo || null,
      userInfo: userInfoMap[index]?.userInfo || null,
    }));
  }

  async create(dto: CreateKycDto, userId: string) {
    // Prevent duplicate KYC per user
    const existing = await this.kycModel.findOne({ userId }).lean().exec();
    if (existing) {
      throw new ConflictException('KYC already exists for this user');
    }
    const created = await this.kycModel.create({
      userId,
      title: dto.title,
      arabicTitle: (dto as any).arabicTitle,
      comments: dto.comments,
      arabicComments: (dto as any).arabicComments,
      urls: dto.urls || [],
      status: KycStatus.PENDING,
    });

    // Create system notification for admin about new KYC upload
    try {
      await this.createAdminNotifications({
        notificationType: NotificationType.NEW_KYC_UPLOADED,
        title: 'New KYC Document Uploaded',
        message: `New KYC document has been uploaded for verification`,
        relatedKycId: created._id.toString(),
        relatedUserId: userId,
        metadata: {
          kycTitle: dto.title,
          documentCount: dto.urls?.length || 0,
        },
        priority: NotificationPriority.HIGH,
      });
    } catch (error) {
      this.logger.warn('Failed to create KYC upload notification:', error);
    }

    const kycData = created.toJSON();
    return this.appendVendorAndUserInfo(kycData, userId);
  }

  async approve(id: string, status: KycStatus) {
    const updated = await this.kycModel
      .findByIdAndUpdate(id, { $set: { status } }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('KYC record not found');

    // Reflect KYC status on vendor status
    try {
      // Find vendor by userId
      const vendor = await this.vendorModel.findOne({ userId: updated.userId }).exec();
      if (vendor) {
        let vendorStatus: VendorStatus | undefined;
        switch (status) {
          case KycStatus.APPROVED:
            vendorStatus = VendorStatus.ACTIVE;
            break;
          case KycStatus.REJECTED:
            vendorStatus = VendorStatus.REJECTED;
            break;
          case KycStatus.PENDING:
            vendorStatus = VendorStatus.PENDING;
            break;
          case KycStatus.INACTIVE:
            vendorStatus = VendorStatus.INACTIVE;
            break;
          default:
            vendorStatus = undefined;
        }
        if (vendorStatus) {
          await this.vendorModel
            .findByIdAndUpdate(vendor._id, { $set: { status: vendorStatus } })
            .exec();
          // If vendor is set to INACTIVE, cascade to products
          if (vendorStatus === VendorStatus.INACTIVE) {
            await this.productModel
              .updateMany({ vendorId: vendor._id }, { $set: { isActive: false } })
              .exec();
          }
        }
      }
    } catch {}

    // Create system notifications for KYC status change
    try {
      // Notification for admin about KYC status update
      await this.createAdminNotifications({
        notificationType: NotificationType.NEW_KYC_UPLOADED, // Reusing this type for status updates
        title: 'KYC Status Updated',
        message: `KYC status has been updated to ${status}`,
        relatedKycId: updated._id.toString(),
        relatedUserId: updated.userId.toString(),
        metadata: {
          newStatus: status,
          updatedBy: 'admin',
        },
        priority: NotificationPriority.NORMAL,
      });

      // Notification for vendor about KYC approval (only if approved)
      await this.createVendorKycApprovalNotification(updated.userId.toString(), status);
    } catch (error) {
      this.logger.warn('Failed to create KYC status update notifications:', error);
    }

    const kycData = updated.toJSON();
    return this.appendVendorAndUserInfo(kycData, updated.userId.toString());
  }

  async updateKyc(id: string, dto: UpdateKycDto, userId: string) {
    const record = await this.kycModel.findById(id).exec();
    if (!record) throw new NotFoundException('KYC record not found');
    if (record.userId.toString() !== userId)
      throw new ForbiddenException('You do not own this KYC');
    if (![KycStatus.PENDING, KycStatus.REJECTED].includes(record.status)) {
      throw new ForbiddenException('KYC is locked and cannot be modified');
    }

    // Store the previous status to check if we need to update vendor status
    const previousStatus = record.status;

    // Update KYC fields
    record.title = dto.title ?? record.title;
    (record as any).arabicTitle = (dto as any).arabicTitle ?? (record as any).arabicTitle;
    record.comments = dto.comments ?? record.comments;
    (record as any).arabicComments = (dto as any).arabicComments ?? (record as any).arabicComments;
    if (dto.urls) record.urls = dto.urls;

    // When vendor updates KYC, move status back to PENDING for re-verification
    record.status = KycStatus.PENDING;

    await record.save();

    // If KYC was previously APPROVED or REJECTED and now moved to PENDING, update vendor status to PENDING
    if (previousStatus === KycStatus.APPROVED || previousStatus === KycStatus.REJECTED) {
      const vendor = await this.vendorModel.findOne({ userId: record.userId }).exec();
      if (vendor) {
        await this.vendorModel
          .findByIdAndUpdate(vendor._id, { status: VendorStatus.PENDING }, { new: true })
          .exec();
      }
    }

    const kycData = record.toJSON();
    return this.appendVendorAndUserInfo(kycData, record.userId.toString());
  }

  async listAll() {
    const kycRecords = await this.kycModel
      .find()
      .sort({ createdAt: -1 })
      .lean({ virtuals: true })
      .exec();
    return this.appendVendorAndUserInfoToMultiple(kycRecords);
  }

  async listKyc(userId: string) {
    const kycRecords = await this.kycModel
      .find({ userId })
      .sort({ createdAt: -1 })
      .lean({ virtuals: true })
      .exec();
    return this.appendVendorAndUserInfoToMultiple(kycRecords);
  }

  async listKycByUserId(userId: string) {
    const kycRecords = await this.kycModel
      .find({ userId })
      .sort({ createdAt: -1 })
      .lean({ virtuals: true })
      .exec();
    return this.appendVendorAndUserInfoToMultiple(kycRecords);
  }

  async deleteKycAsAdmin(id: string) {
    const deleted = await this.kycModel.findByIdAndDelete(id).exec();
    if (!deleted) throw new NotFoundException('KYC record not found');

    // Cascade: set related vendor to INACTIVE and all their products to isActive: false
    const vendor = await this.vendorModel.findOne({ userId: deleted.userId }).exec();
    if (vendor) {
      await this.vendorModel.findByIdAndUpdate(vendor._id, { $set: { status: 'inactive' } }).exec();
      await this.productModel
        .updateMany({ vendorId: vendor._id }, { $set: { isActive: false } })
        .exec();
    }

    return { success: true };
  }

  /**
   * Update overall KYC status based on all documents
   */
  public async updateOverallKycStatus(kycId: string) {
    const documents = await this.kycDocumentsModel.find({ kyc_id: kycId }).exec();

    let overallStatus: KycStatus;

    // Check if any document is under review
    if (documents.some((doc) => doc.status === KycDocumentsStatus.UNDER_REVIEW)) {
      overallStatus = KycStatus.PENDING;
    } else {
      // Check if all required documents are approved
      const requiredConfigs = await this.adminKycConfigModel
        .find({ isRequired: true, isActive: true })
        .exec();
      const requiredConfigIds = requiredConfigs.map((config) => config._id.toString());

      // Get all required document types for this KYC
      const requiredDocuments = documents.filter((doc) =>
        requiredConfigIds.includes(doc.admin_kyc_id.toString())
      );

      // Check if all required documents exist and are approved
      const allRequiredApproved =
        requiredDocuments.length === requiredConfigIds.length &&
        requiredDocuments.every((doc) => doc.status === KycDocumentsStatus.APPROVED);

      if (allRequiredApproved) {
        overallStatus = KycStatus.APPROVED;
      } else {
        overallStatus = KycStatus.PENDING;
      }
    }

    await this.kycModel.findByIdAndUpdate(kycId, { status: overallStatus }).exec();

    // Update vendor status based on KYC status
    const kyc = await this.kycModel.findById(kycId).exec();
    if (kyc) {
      await this.updateVendorStatus(kyc.userId.toString(), overallStatus);
    }
  }

  /**
   * Update vendor status based on KYC status
   */
  private async updateVendorStatus(userId: string, kycStatus: KycStatus) {
    const vendor = await this.vendorModel.findOne({ userId }).exec();
    if (!vendor) return;

    let vendorStatus: VendorStatus;
    switch (kycStatus) {
      case KycStatus.APPROVED:
        vendorStatus = VendorStatus.ACTIVE;
        break;
      case KycStatus.PENDING:
        vendorStatus = VendorStatus.PENDING;
        break;
      default:
        vendorStatus = VendorStatus.PENDING;
    }

    await this.vendorModel.findByIdAndUpdate(vendor._id, { status: vendorStatus }).exec();
  }
}
