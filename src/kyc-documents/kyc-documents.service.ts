import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  KycDocuments,
  KycDocumentsDocument,
  KycDocumentsStatus,
} from './schemas/kyc-documents.schema';
import { KycDocument, KycStatus } from '../kyc/schemas/kyc.schema';
import { AdminKycConfigurationDocument } from '../admin-kyc-configurations';
import { Vendor, VendorDocument, VendorStatus } from '../vendors/schemas/vendor.schema';
import { Profile, ProfileDocument } from '../profiles/schemas/profile.schema';
import { User, UserDocument } from '../users/schemas/user.schema';
import {
  CreateKycDocumentsDto,
  UpdateKycDocumentsDto,
  SubmitKycDocumentsDto,
} from './dto/kyc-documents.dto';
import { UserInfoHelper } from '../common/helpers/user-info.helper';
import { NotificationsService } from '../notifications/notifications.service';
import {
  RecipientType,
  NotificationType,
  NotificationPriority,
} from '../notifications/schemas/system-notification.schema';
import { UserRole } from '../users/schemas/user.enums';

interface AdminNotificationData {
  notificationType: NotificationType;
  title: string;
  message: string;
  relatedKycId?: string;
  relatedUserId?: string;
  metadata?: Record<string, unknown>;
  priority?: NotificationPriority;
}

interface KycDocumentResponse {
  kyc: Record<string, unknown>;
  documents: Record<string, unknown>[];
  message?: string;
}

interface AdminKycConfigInfo {
  id: string;
  title: string;
  arabicTitle: string;
  description: string;
  arabicDescription: string;
  isRequired: boolean;
  isActive: boolean;
  imageUrl: string[];
}

@Injectable()
export class KycDocumentsService {
  private readonly logger = new Logger(KycDocumentsService.name);

  constructor(
    @InjectModel(KycDocuments.name) private readonly kycDocumentsModel: Model<KycDocumentsDocument>,
    @InjectModel('kyc') private readonly kycModel: Model<KycDocument>,
    @InjectModel('admin_kyc_configurations')
    private readonly adminKycConfigModel: Model<AdminKycConfigurationDocument>,
    @InjectModel(Vendor.name) private readonly vendorModel: Model<VendorDocument>,
    @InjectModel(Profile.name) private readonly profileModel: Model<ProfileDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly userInfoHelper: UserInfoHelper,
    private readonly notificationsService: NotificationsService
  ) {}

  /**
   * Get user's full name from profile
   */
  private async getUserName(userId: string): Promise<string> {
    try {
      const profile = await this.profileModel.findOne({ userId }).exec();
      return profile?.fullName || 'User';
    } catch (error) {
      console.error('Error fetching user profile:', error);
      return 'User';
    }
  }

  /**
   * Debug method to check admin users - can be called for testing
   */
  async debugAdminUsers(): Promise<{
    totalUsers: number;
    adminUsers: number;
    activeAdminUsers: number;
    details: {
      allUsers: Array<{
        id: string;
        roles: UserRole[];
        status: string;
        phone?: string;
        email?: string;
      }>;
      adminUsers: Array<{
        id: string;
        roles: UserRole[];
        status: string;
        phone?: string;
        email?: string;
      }>;
      activeAdminUsers: Array<{
        id: string;
        roles: UserRole[];
        status: string;
        phone?: string;
        email?: string;
      }>;
    };
  }> {
    try {
      this.logger.debug('Checking all users in database...');

      const allUsers = await this.userModel
        .find({})
        .select('_id roles status phoneE164 email')
        .exec();
      this.logger.debug(`Total users found: ${allUsers.length}`);

      const adminUsers = await this.userModel
        .find({
          roles: { $in: [UserRole.ADMIN, UserRole.SUB_ADMIN] },
        })
        .select('_id roles status phoneE164 email')
        .exec();

      this.logger.debug(`Admin users found: ${adminUsers.length}`);

      const activeAdminUsers = await this.userModel
        .find({
          roles: { $in: [UserRole.ADMIN, UserRole.SUB_ADMIN] },
          status: 'active',
        })
        .select('_id roles status phoneE164 email')
        .exec();

      this.logger.debug(`Active admin users found: ${activeAdminUsers.length}`);

      const mapUser = (user: UserDocument) => ({
        id: user._id.toString(),
        roles: user.roles,
        status: user.status,
        phone: user.phoneE164,
        email: user.email,
      });

      return {
        totalUsers: allUsers.length,
        adminUsers: adminUsers.length,
        activeAdminUsers: activeAdminUsers.length,
        details: {
          allUsers: allUsers.map(mapUser),
          adminUsers: adminUsers.map(mapUser),
          activeAdminUsers: activeAdminUsers.map(mapUser),
        },
      };
    } catch (error) {
      this.logger.error('Debug admin users failed:', error);
      throw error;
    }
  }

  /**
   * Get all admin and sub-admin user IDs for system notifications
   */
  private async getAdminUserIds(): Promise<string[]> {
    try {
      this.logger.debug('Fetching admin user IDs for notifications...');

      const adminUsers = await this.userModel
        .find({
          roles: { $in: [UserRole.ADMIN, UserRole.SUB_ADMIN] },
          status: 'active',
        })
        .select('_id')
        .lean()
        .exec();

      const adminIds = adminUsers.map((user) => user._id.toString());
      this.logger.debug(`Found ${adminIds.length} admin users for notifications`);

      return adminIds;
    } catch (error) {
      this.logger.error('Failed to get admin user IDs for notifications:', error);
      return [];
    }
  }

  /**
   * Create system notifications for all admin users
   */
  private async createAdminNotifications(notificationData: AdminNotificationData): Promise<void> {
    try {
      this.logger.debug('Creating admin notifications', {
        type: notificationData.notificationType,
        title: notificationData.title,
        priority: notificationData.priority,
      });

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

      this.logger.debug(`Sending ${notifications.length} notifications to service`);

      await this.notificationsService.createSystemNotificationsBatch(notifications);
      this.logger.debug('Notifications created successfully');
    } catch (error) {
      this.logger.error('Failed to create admin notifications:', error);
      // Don't re-throw to avoid breaking the main flow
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
   * Submit KYC documents for verification (Next Step endpoint)
   */
  async submitKycDocuments(
    dto: SubmitKycDocumentsDto,
    userId: string
  ): Promise<KycDocumentResponse> {
    // Check if user already has KYC records
    const existingKyc = await this.kycModel.findOne({ userId }).exec();
    if (existingKyc) {
      // Update existing documents or create new ones
      const updatedDocuments = [];

      for (const doc of dto.documents) {
        // Validate admin_kyc_id format and existence
        if (!Types.ObjectId.isValid(doc.admin_kyc_id)) {
          throw new BadRequestException(
            `Invalid admin_kyc_id format: "${doc.admin_kyc_id}". Must be a valid MongoDB ObjectId.`
          );
        }

        const adminConfig = await this.adminKycConfigModel.findById(doc.admin_kyc_id).exec();
        if (!adminConfig) {
          throw new BadRequestException(
            `Admin KYC configuration not found with ID: "${doc.admin_kyc_id}". Please provide a valid admin_kyc_id.`
          );
        }

        if (!adminConfig.isActive) {
          throw new BadRequestException(
            `Admin KYC configuration with ID "${doc.admin_kyc_id}" is not active. Please contact administrator.`
          );
        }

        // Check if document already exists for this admin_kyc_id
        const existingDoc = await this.kycDocumentsModel
          .findOne({
            kyc_id: existingKyc._id,
            admin_kyc_id: doc.admin_kyc_id,
          })
          .exec();

        if (existingDoc) {
          // Update existing document
          existingDoc.documents_urls = doc.documents_urls;
          existingDoc.vendor_comments = doc.vendor_comments;
          existingDoc.status = doc.status || KycDocumentsStatus.UNDER_REVIEW;
          existingDoc.admin_comments = doc.admin_comments;
          await existingDoc.save();
          updatedDocuments.push(existingDoc);
        } else {
          // Create new document
          const newDoc = await this.kycDocumentsModel.create({
            userId,
            admin_kyc_id: doc.admin_kyc_id,
            kyc_id: existingKyc._id,
            documents_urls: doc.documents_urls,
            vendor_comments: doc.vendor_comments,
            status: doc.status || KycDocumentsStatus.UNDER_REVIEW,
            admin_comments: doc.admin_comments,
          });
          updatedDocuments.push(newDoc);
        }
      }

      // Update overall KYC status after document updates
      await this.updateOverallKycStatus(existingKyc._id.toString());

      // Get all documents for this KYC with populated info
      const allDocuments = await this.kycDocumentsModel
        .find({ kyc_id: existingKyc._id })
        .populate('admin_kyc_id')
        .populate('kyc_id')
        .sort({ createdAt: -1 })
        .lean({ virtuals: true })
        .exec();

      const documentsWithInfo = await this.appendUserAndConfigInfoToMultiple(allDocuments);

      // Create system notification for admin about new KYC documents upload
      const userName = await this.getUserName(userId);
      await this.createAdminNotifications({
        notificationType: NotificationType.NEW_KYC_UPLOADED,
        title: 'New KYC Documents Uploaded',
        message: `${userName} has uploaded ${dto.documents.length} KYC document(s) for verification`,
        relatedKycId: existingKyc._id.toString(),
        relatedUserId: userId,
        metadata: {
          userName: userName,
          documentCount: dto.documents.length,
          documentTypes: dto.documents.map((doc) => doc.admin_kyc_id),
        },
        priority: NotificationPriority.HIGH,
      });

      return {
        kyc: existingKyc.toJSON(),
        documents: documentsWithInfo,
        message: 'KYC documents updated successfully.',
      };
    }

    // Validate admin_kyc_id format and existence for each document
    for (const doc of dto.documents) {
      // Validate MongoDB ObjectId format
      if (!Types.ObjectId.isValid(doc.admin_kyc_id)) {
        throw new BadRequestException(
          `Invalid admin_kyc_id format: "${doc.admin_kyc_id}". Must be a valid MongoDB ObjectId.`
        );
      }

      // Check if admin KYC configuration exists
      const adminConfig = await this.adminKycConfigModel.findById(doc.admin_kyc_id).exec();
      if (!adminConfig) {
        throw new BadRequestException(
          `Admin KYC configuration not found with ID: "${doc.admin_kyc_id}". Please provide a valid admin_kyc_id.`
        );
      }

      // Check if configuration is active
      if (!adminConfig.isActive) {
        throw new BadRequestException(
          `Admin KYC configuration with ID "${doc.admin_kyc_id}" is not active. Please contact administrator.`
        );
      }
    }

    // Get user's name for KYC title
    const userName = await this.getUserName(userId);

    // First, create a new KYC entry
    const kycEntry = await this.kycModel.create({
      userId,
      title: `${userName} - KYC Verification`,
      arabicTitle: `${userName} - التحقق من الهوية`,
      status: KycStatus.PENDING,
    });

    // Create KYC documents for each submitted document
    const kycDocuments = await Promise.all(
      dto.documents.map(async (doc) => {
        return this.kycDocumentsModel.create({
          userId,
          admin_kyc_id: doc.admin_kyc_id,
          kyc_id: kycEntry._id,
          documents_urls: doc.documents_urls,
          vendor_comments: doc.vendor_comments,
          status: doc.status || KycDocumentsStatus.UNDER_REVIEW,
          admin_comments: doc.admin_comments,
        });
      })
    );

    // Create system notification for admin about new KYC documents upload
    await this.createAdminNotifications({
      notificationType: NotificationType.NEW_KYC_UPLOADED,
      title: 'New KYC Documents Uploaded',
      message: `${userName} has uploaded ${dto.documents.length} KYC document(s) for verification`,
      relatedKycId: kycEntry._id.toString(),
      relatedUserId: userId,
      metadata: {
        userName: userName,
        documentCount: dto.documents.length,
        documentTypes: dto.documents.map((doc) => doc.admin_kyc_id),
      },
      priority: NotificationPriority.HIGH,
    });
    return {
      kyc: kycEntry.toJSON(),
      documents: kycDocuments.map((doc) => doc.toJSON()),
    };
  }

  /**
   * Create a single KYC document
   */
  async create(
    dto: CreateKycDocumentsDto,
    userId: string
  ): Promise<KycDocumentResponse | Record<string, unknown>> {
    // Check if user already has KYC records
    const existingKyc = await this.kycModel.findOne({ userId }).exec();
    if (existingKyc) {
      // Return existing KYC and its documents instead of creating new ones
      const existingDocuments = await this.kycDocumentsModel
        .find({ kyc_id: existingKyc._id })
        .populate('admin_kyc_id')
        .populate('kyc_id')
        .sort({ createdAt: -1 })
        .lean({ virtuals: true })
        .exec();

      const documentsWithInfo = await this.appendUserAndConfigInfoToMultiple(existingDocuments);

      return {
        kyc: existingKyc.toJSON(),
        documents: documentsWithInfo,
        message: 'User already has existing KYC record. Returning current KYC information.',
      };
    }

    // Validate admin_kyc_id format and existence
    if (!Types.ObjectId.isValid(dto.admin_kyc_id)) {
      throw new BadRequestException(
        `Invalid admin_kyc_id format: "${dto.admin_kyc_id}". Must be a valid MongoDB ObjectId.`
      );
    }

    // Check if admin KYC configuration exists
    const adminConfig = await this.adminKycConfigModel.findById(dto.admin_kyc_id).exec();
    if (!adminConfig) {
      throw new BadRequestException(
        `Admin KYC configuration not found with ID: "${dto.admin_kyc_id}". Please provide a valid admin_kyc_id.`
      );
    }

    // Check if configuration is active
    if (!adminConfig.isActive) {
      throw new BadRequestException(
        `Admin KYC configuration with ID "${dto.admin_kyc_id}" is not active. Please contact administrator.`
      );
    }

    // Get user's name for KYC title
    const userName = await this.getUserName(userId);

    // Create a new KYC entry
    const kycEntry = await this.kycModel.create({
      userId,
      title: `${userName} - KYC Verification`,
      arabicTitle: `${userName} - التحقق من الهوية`,
      status: KycStatus.PENDING,
    });

    const created = await this.kycDocumentsModel.create({
      userId,
      admin_kyc_id: dto.admin_kyc_id,
      kyc_id: kycEntry._id,
      documents_urls: dto.documents_urls,
      vendor_comments: dto.vendor_comments,
      status: dto.status || KycDocumentsStatus.UNDER_REVIEW,
      admin_comments: dto.admin_comments,
    });

    // Create system notification for admin about new KYC document upload
    await this.createAdminNotifications({
      notificationType: NotificationType.NEW_KYC_UPLOADED,
      title: 'New KYC Document Uploaded',
      message: `${userName} has uploaded a new KYC document for verification`,
      relatedKycId: kycEntry._id.toString(),
      relatedUserId: userId,
      metadata: {
        userName: userName,
        documentType: dto.admin_kyc_id,
        documentCount: dto.documents_urls?.length || 0,
      },
      priority: NotificationPriority.HIGH,
    });

    return this.appendUserAndConfigInfo(created.toJSON(), userId, dto.admin_kyc_id);
  }

  /**
   * Update KYC document (vendor only)
   */
  async update(
    id: string,
    dto: UpdateKycDocumentsDto,
    userId: string
  ): Promise<Record<string, unknown>> {
    const record = await this.kycDocumentsModel.findById(id).exec();
    if (!record) throw new NotFoundException('KYC document not found');
    if (record.userId.toString() !== userId)
      throw new ForbiddenException('You do not own this KYC document');
    if (![KycDocumentsStatus.UNDER_REVIEW, KycDocumentsStatus.REJECTED].includes(record.status)) {
      throw new ForbiddenException('KYC document is locked and cannot be modified');
    }

    if (dto.documents_urls) record.documents_urls = dto.documents_urls;
    if (dto.vendor_comments !== undefined) record.vendor_comments = dto.vendor_comments;

    // When vendor updates KYC document, move status back to UNDER_REVIEW for re-verification
    record.status = KycDocumentsStatus.UNDER_REVIEW;

    await record.save();
    return this.appendUserAndConfigInfo(record.toJSON(), userId, record.admin_kyc_id.toString());
  }

  /**
   * Approve/Reject KYC document (admin only)
   */
  async approve(
    id: string,
    status: KycDocumentsStatus,
    adminComments?: string
  ): Promise<Record<string, unknown>> {
    const updated = await this.kycDocumentsModel
      .findByIdAndUpdate(
        id,
        {
          $set: {
            status,
            admin_comments: adminComments,
          },
        },
        { new: true }
      )
      .exec();

    if (!updated) throw new NotFoundException('KYC document not found');

    // Update overall KYC status based on all documents
    await this.updateOverallKycStatus(updated.kyc_id.toString());

    return this.appendUserAndConfigInfo(
      updated.toJSON(),
      updated.userId.toString(),
      updated.admin_kyc_id.toString()
    );
  }

  /**
   * Update overall KYC status based on all documents
   */
  public async updateOverallKycStatus(kycId: string): Promise<void> {
    const documents = await this.kycDocumentsModel.find({ kyc_id: kycId }).exec();

    let overallStatus: KycStatus;

    // Get all required and active admin KYC configurations
    const requiredConfigs = await this.adminKycConfigModel
      .find({ isRequired: true, isActive: true })
      .exec();
    const requiredConfigIds = requiredConfigs.map((config) => config._id.toString());

    // Get all required document types for this KYC
    const requiredDocuments = documents.filter((doc) =>
      requiredConfigIds.includes(doc.admin_kyc_id.toString())
    );

    // Check if any required document is under review or rejected
    const hasUnderReviewOrRejected = requiredDocuments.some(
      (doc) =>
        doc.status === KycDocumentsStatus.UNDER_REVIEW || doc.status === KycDocumentsStatus.REJECTED
    );

    if (hasUnderReviewOrRejected) {
      overallStatus = KycStatus.PENDING;
    } else {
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

    // Get the previous status before updating
    const previousKyc = await this.kycModel.findById(kycId).exec();
    const previousStatus = previousKyc?.status;

    await this.kycModel.findByIdAndUpdate(kycId, { status: overallStatus }).exec();

    // Update vendor status based on KYC status
    const kyc = await this.kycModel.findById(kycId).exec();
    if (kyc) {
      await this.updateVendorStatus(kyc.userId.toString(), overallStatus);

      // Create notification for vendor if KYC status changed to approved
      if (previousStatus !== KycStatus.APPROVED && overallStatus === KycStatus.APPROVED) {
        await this.createVendorKycApprovalNotification(kyc.userId.toString(), overallStatus);
      }
    }
  }

  /**
   * Update vendor status based on KYC status
   */
  private async updateVendorStatus(userId: string, kycStatus: KycStatus): Promise<void> {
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

  /**
   * Get all KYC documents (admin only)
   */
  async listAll(): Promise<Record<string, unknown>[]> {
    const documents = await this.kycDocumentsModel
      .find()
      .populate('admin_kyc_id')
      .populate('kyc_id')
      .sort({ createdAt: -1 })
      .lean({ virtuals: true })
      .exec();

    return this.appendUserAndConfigInfoToMultiple(documents);
  }

  /**
   * Get KYC documents by user ID
   */
  async listByUserId(userId: string): Promise<Record<string, unknown>[]> {
    const documents = await this.kycDocumentsModel
      .find({ userId })
      .populate('admin_kyc_id')
      .populate('kyc_id')
      .sort({ createdAt: -1 })
      .lean({ virtuals: true })
      .exec();

    // Trigger status update if documents exist
    if (documents && documents.length > 0) {
      // Extract kyc_id from the first document (all documents for a user share the same kyc_id)
      const kycId = documents[0].kyc_id?._id || documents[0].kyc_id;
      if (kycId) {
        const kycIdString = typeof kycId === 'string' ? kycId : kycId.toString();
        await this.updateOverallKycStatus(kycIdString);
      }
    }

    return this.appendUserAndConfigInfoToMultiple(documents);
  }

  /**
   * Get KYC documents by KYC ID
   */
  async listByKycId(kycId: string): Promise<Record<string, unknown>[]> {
    const documents = await this.kycDocumentsModel
      .find({ kyc_id: kycId })
      .populate('admin_kyc_id')
      .populate('kyc_id')
      .sort({ createdAt: -1 })
      .lean({ virtuals: true })
      .exec();

    // Trigger status update if documents exist
    if (documents && documents.length > 0) {
      await this.updateOverallKycStatus(kycId);
    }

    return this.appendUserAndConfigInfoToMultiple(documents);
  }

  /**
   * Delete KYC document (admin only)
   */
  async delete(id: string): Promise<{ success: boolean }> {
    const deleted = await this.kycDocumentsModel.findByIdAndDelete(id).exec();
    if (!deleted) throw new NotFoundException('KYC document not found');

    // Update overall KYC status after deletion
    await this.updateOverallKycStatus(deleted.kyc_id.toString());

    return { success: true };
  }

  /**
   * Append user and configuration information to a response object
   */
  private async appendUserAndConfigInfo(
    response: Record<string, unknown>,
    userId: string,
    adminKycId: string
  ): Promise<Record<string, unknown>> {
    const [userInfo, configInfo] = await Promise.all([
      this.userInfoHelper.getUserInfo(userId),
      this.getAdminKycConfigInfo(adminKycId),
    ]);

    return {
      ...response,
      userInfo: userInfo,
      configInfo: configInfo,
    };
  }

  /**
   * Append user and configuration information to multiple response objects
   */
  private async appendUserAndConfigInfoToMultiple(
    responses: Record<string, unknown>[]
  ): Promise<Record<string, unknown>[]> {
    const [userInfoMap, configInfoMap] = await Promise.all([
      this.userInfoHelper.appendUserInfoToMultipleResponses(responses, 'userId'),
      this.appendAdminKycConfigInfoToMultipleResponses(responses, 'admin_kyc_id'),
    ]);

    return responses.map((response, index) => ({
      ...response,
      userInfo: userInfoMap[index]?.userInfo || null,
      configInfo: (configInfoMap[index] as Record<string, unknown>)?.configInfo || null,
    }));
  }

  /**
   * Get admin KYC configuration info
   */
  private async getAdminKycConfigInfo(adminKycId: string): Promise<AdminKycConfigInfo | null> {
    try {
      const config = await this.adminKycConfigModel.findById(adminKycId).lean().exec();
      return config
        ? {
            id: config._id?.toString() || '',
            title: config.title,
            arabicTitle: config.arabicTitle,
            description: config.description,
            arabicDescription: config.arabicDescription,
            isRequired: config.isRequired,
            isActive: config.isActive,
            imageUrl: config.imageUrl,
          }
        : null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Append admin KYC configuration info to multiple responses
   */
  private async appendAdminKycConfigInfoToMultipleResponses(
    responses: Record<string, unknown>[],
    fieldName: string
  ): Promise<Array<{ configInfo: AdminKycConfigInfo | null }>> {
    const configIds = responses
      .map((response) => response[fieldName])
      .filter((id, index, self) => id && self.indexOf(id) === index);

    const configs = await this.adminKycConfigModel
      .find({ _id: { $in: configIds } })
      .lean()
      .exec();

    const configMap = new Map<string, AdminKycConfigInfo>();
    configs.forEach((config) => {
      configMap.set(config._id.toString(), {
        id: config._id.toString(),
        title: config.title,
        arabicTitle: config.arabicTitle,
        description: config.description,
        arabicDescription: config.arabicDescription,
        isRequired: config.isRequired,
        isActive: config.isActive,
        imageUrl: config.imageUrl,
      });
    });

    return responses.map((response) => ({
      configInfo: configMap.get(response[fieldName]?.toString() || '') || null,
    }));
  }
}
