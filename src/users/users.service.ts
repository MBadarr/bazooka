import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { plainToInstance } from 'class-transformer';
import { Model, Types } from 'mongoose';
import { NotificationsService } from '../notifications/notifications.service';
import { Messages } from '../common/constants/messages';
import { CreateUserDto } from './dto/create-user.dto';
import { CreateUserDtoWithGoogle } from './dto/create-user_with-google.dto';
import { PublicUserDto } from './dto/public-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserRole, UserStatus } from './schemas/user.enums';
import { User, UserDocument } from './schemas/user.schema';
import {
  RecipientType,
  NotificationType,
  NotificationPriority,
} from '../notifications/schemas/system-notification.schema';

@Injectable()
export class UsersService {
  createGoogleUser(arg0: {
    email: string | undefined;
    name: string | undefined;
    photoUrl: string | undefined;
    passwordHash: string;
    provider: string;
    roles: string[];
  }):
    | (import('mongoose').Document<unknown, {}, User, {}, {}> &
        User & { _id: import('mongoose').Types.ObjectId } & { __v: number })
    | PromiseLike<
        | (import('mongoose').Document<unknown, {}, User, {}, object> &
            User & { _id: import('mongoose').Types.ObjectId } & { __v: number })
        | null
      >
    | null {
    throw new Error('Method not implemented.');
  }
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly notificationsService: NotificationsService
  ) {}

  /**
   * Get all admin and sub-admin user IDs for system notifications
   */
  private async getAdminUserIds(): Promise<string[]> {
    try {
      const adminUsers = await this.userModel
        .find({
          roles: { $in: [UserRole.ADMIN, UserRole.SUB_ADMIN] },
          status: UserStatus.ACTIVE,
        })
        .select('_id')
        .exec();

      return adminUsers.map((user) => user._id.toString());
    } catch (error) {
      this.logger.warn('Failed to get admin user IDs for notifications:', error);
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
    relatedUserId?: string;
    relatedOrderId?: string;
    relatedProductId?: string;
    relatedKycId?: string;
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
        relatedUserId: notificationData.relatedUserId,
        relatedOrderId: notificationData.relatedOrderId,
        relatedProductId: notificationData.relatedProductId,
        relatedKycId: notificationData.relatedKycId,
        metadata: notificationData.metadata || {},
        priority: notificationData.priority || NotificationPriority.NORMAL,
      }));

      await this.notificationsService.createSystemNotificationsBatch(notifications);
    } catch (error) {
      this.logger.warn('Failed to create admin notifications:', error);
    }
  }

  /**
   * Handle MongoDB duplicate key errors and convert to appropriate NestJS exceptions
   */
  private handleDuplicateKeyError(error: any): never {
    if (error.code === 11000) {
      // Extract field name from error message
      const fieldMatch = error.message.match(/index: (\w+)_1/);
      const field = fieldMatch ? fieldMatch[1] : 'field';

      if (field === 'email') {
        throw new ConflictException(Messages.AUTH_ALREADY_REGISTERED);
      } else if (field === 'phoneE164') {
        throw new ConflictException(Messages.AUTH_ALREADY_REGISTERED);
      } else {
        throw new ConflictException(`Duplicate ${field} value`);
      }
    }
    throw error;
  }

  /**
   * Create a new user. Phone is required; if a user with the phone already exists,
   * this returns the existing user (idempotent create).
   *
   * This behavior fits OTP-first flows where a user record may be created when
   * an OTP is issued/verified.
   */
  async create(createUserDto: CreateUserDto): Promise<PublicUserDto> {
    const phone = createUserDto.phoneE164;

    // Quick validation
    if (!phone) {
      throw new BadRequestException('phoneE164 is required');
    }

    // If user already exists with this phone, return public projection (idempotent).
    const existing = await this.userModel.findOne({ phoneE164: phone }).exec();
    if (existing) {
      return this.toPublic(existing);
    }

    try {
      const created = await this.userModel.create({
        phoneE164: phone,
        email: createUserDto.email,
        roles: createUserDto.roles ?? undefined,
        metadata: createUserDto.metadata ?? undefined,
        registrationType: createUserDto.registrationType ?? undefined,
      });

      this.logger.log(`Created user ${created._id} (phone=${phone})`);

      // Ensure default notifications document exists with defaults true/true
      try {
        await this.notificationsService.updateUserNotifications(created._id.toString(), {});
      } catch (e: any) {
        this.logger.warn(
          `Failed to initialize notifications for user ${created._id}: ${
            e && typeof e === 'object' && 'message' in e ? (e as any).message : e
          }`
        );
      }

      // Create system notification for admin about new user registration
      try {
        const userRoles = created.roles || ['client'];
        const isVendor = userRoles.includes(UserRole.VENDOR);

        await this.createAdminNotifications({
          notificationType: isVendor
            ? NotificationType.NEW_VENDOR_REGISTERED
            : NotificationType.NEW_USER_REGISTERED,
          title: isVendor ? 'New Vendor Registration' : 'New User Registration',
          message: `New ${isVendor ? 'vendor' : 'user'} registered with phone ${phone}${
            created.email ? ` and email ${created.email}` : ''
          }`,
          relatedUserId: created._id.toString(),
          metadata: {
            userRole: userRoles[0],
            registrationType: created.registrationType || 'phone',
            phoneE164: phone,
            email: created.email || null,
          },
          priority: isVendor ? NotificationPriority.HIGH : NotificationPriority.NORMAL,
        });
      } catch (e: any) {
        this.logger.warn(
          `Failed to create system notification for user registration ${created._id}: ${
            e && typeof e === 'object' && 'message' in e ? (e as any).message : e
          }`
        );
      }

      return this.toPublic(created);
    } catch (error: any) {
      this.handleDuplicateKeyError(error);
    }
  }

  async createwithgoogle(createUserDto: CreateUserDtoWithGoogle): Promise<UserDocument> {
    const existing = await this.userModel.findOne({ email: createUserDto.email }).exec();
    if (existing) return existing;

    return await this.userModel.create({
      email: createUserDto.email,
      name: createUserDto.name,
      photoUrl: createUserDto.photoUrl,
      passwordHash: createUserDto.passwordHash,
      provider: 'google',
      roles: createUserDto.roles ?? ['client'],
      metadata: createUserDto.metadata ?? {},
      registrationType: 'google',
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  /**
   * Find user by id. Throws NotFoundException if not found.
   */
  async findById(id: string): Promise<UserDocument> {
    const user = await this.userModel.findById(id).populate('addresses').exec();
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  /**
   * Find user by phone E.164. Returns null if not found.
   */
  async findByPhone(phoneE164: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ phoneE164 }).exec();
  }

  /**
   * Find user by email. Returns null if not found.
   */
  async findByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email: email?.toLowerCase() }).exec();
  }

  /**
   * Create a new user by email (idempotent). If a user exists with this email,
   * return the existing user as PublicUserDto.
   */
  async createByEmail(email: string): Promise<PublicUserDto> {
    const normalized = email?.toLowerCase();
    if (!normalized) {
      throw new BadRequestException('email is required');
    }
    const existing = await this.userModel.findOne({ email: normalized }).exec();
    if (existing) return this.toPublic(existing);

    try {
      const created = await this.userModel.create({ email: normalized });
      this.logger.log(`Created user ${created._id} (email=${normalized})`);

      try {
        await this.notificationsService.updateUserNotifications(created._id.toString(), {});
      } catch (e: any) {
        this.logger.warn(
          `Failed to initialize notifications for user ${created._id}: ${
            e && typeof e === 'object' && 'message' in e ? (e as any).message : e
          }`
        );
      }

      // Create system notification for admin about new user registration
      try {
        await this.createAdminNotifications({
          notificationType: NotificationType.NEW_USER_REGISTERED,
          title: 'New User Registration',
          message: `New user registered with email ${normalized}`,
          relatedUserId: created._id.toString(),
          metadata: {
            userRole: 'client',
            registrationType: 'email',
            email: normalized,
          },
          priority: NotificationPriority.NORMAL,
        });
      } catch (e: any) {
        this.logger.warn(
          `Failed to create system notification for user registration ${created._id}: ${
            e && typeof e === 'object' && 'message' in e ? (e as any).message : e
          }`
        );
      }

      return this.toPublic(created);
    } catch (error: any) {
      this.handleDuplicateKeyError(error);
    }
  }

  /** Mark email as verified and set emailVerifiedAt */
  async markEmailVerified(id: string): Promise<void> {
    const user = await this.userModel
      .findByIdAndUpdate(
        id,
        { $set: { emailVerifiedAt: new Date(), status: UserStatus.ACTIVE } },
        { new: true }
      )
      .exec();

    if (user) {
      // Create system notification for admin about email verification
      try {
        const userRoles = user.roles || ['client'];
        const isVendor = userRoles.includes(UserRole.VENDOR);

        await this.createAdminNotifications({
          notificationType: isVendor
            ? NotificationType.VENDOR_VERIFIED
            : NotificationType.USER_VERIFIED,
          title: isVendor ? 'Vendor Email Verified' : 'User Email Verified',
          message: `${isVendor ? 'Vendor' : 'User'} ${
            user.email || user.phoneE164
          } has verified their email address`,
          relatedUserId: user._id.toString(),
          metadata: {
            userRole: userRoles[0],
            verificationType: 'email',
            email: user.email || null,
            phoneE164: user.phoneE164 || null,
          },
          priority: isVendor ? NotificationPriority.HIGH : NotificationPriority.NORMAL,
        });
      } catch (e: any) {
        this.logger.warn(
          `Failed to create system notification for email verification ${id}: ${
            e && typeof e === 'object' && 'message' in e ? (e as any).message : e
          }`
        );
      }
    }
  }

  /**
   * Update user by id. Returns PublicUserDto.
   */
  async update(id: string, updateUserDto: UpdateUserDto): Promise<PublicUserDto> {
    const updated = await this.userModel
      .findByIdAndUpdate(id, { $set: updateUserDto }, { new: true })
      .exec();

    if (!updated) throw new NotFoundException('User not found');
    return this.toPublic(updated);
  }

  /**
   * Soft-delete (or block) user by setting status to BLOCKED.
   */
  async blockUser(id: string) {
    const updated = await this.userModel
      .findByIdAndUpdate(id, { $set: { status: 'blocked' } }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('User not found');
    return this.toPublic(updated);
  }

  /**
   * Mark phone as verified and set phoneVerifiedAt
   */
  async markPhoneVerified(id: string): Promise<void> {
    const user = await this.userModel
      .findByIdAndUpdate(
        id,
        { $set: { phoneVerifiedAt: new Date(), status: UserStatus.ACTIVE } },
        { new: true }
      )
      .exec();

    if (user) {
      // Create system notification for admin about phone verification
      try {
        const userRoles = user.roles || ['client'];
        const isVendor = userRoles.includes(UserRole.VENDOR);

        await this.createAdminNotifications({
          notificationType: isVendor
            ? NotificationType.VENDOR_VERIFIED
            : NotificationType.USER_VERIFIED,
          title: isVendor ? 'Vendor Phone Verified' : 'User Phone Verified',
          message: `${isVendor ? 'Vendor' : 'User'} ${
            user.email || user.phoneE164
          } has verified their phone number`,
          relatedUserId: user._id.toString(),
          metadata: {
            userRole: userRoles[0],
            verificationType: 'phone',
            email: user.email || null,
            phoneE164: user.phoneE164 || null,
          },
          priority: isVendor ? NotificationPriority.HIGH : NotificationPriority.NORMAL,
        });
      } catch (e: any) {
        this.logger.warn(
          `Failed to create system notification for phone verification ${id}: ${
            e && typeof e === 'object' && 'message' in e ? (e as any).message : e
          }`
        );
      }
    }
  }

  /**
   * Update lastLoginAt timestamp
   */
  async setLastLogin(id: string): Promise<void> {
    await this.userModel.findByIdAndUpdate(id, { $set: { lastLoginAt: new Date() } }).exec();
  }

  /**
   * Update lastLoginAt timestamp
   */
  async set(id: string): Promise<void> {
    await this.userModel.findByIdAndUpdate(id, { $set: { lastLoginAt: new Date() } }).exec();
  }

  /**
   * If the user has client role, set status to ACTIVE (idempotent)
   */
  async activateIfClient(id: string): Promise<void> {
    const user = await this.userModel.findById(id).select(['roles', 'status']).exec();
    if (!user) return;
    const hasClient = Array.isArray(user.roles) && user.roles.includes(UserRole.CLIENT);
    if (hasClient && user.status !== UserStatus.ACTIVE) {
      await this.userModel.findByIdAndUpdate(id, { $set: { status: UserStatus.ACTIVE } }).exec();
    }
  }

  /**
   * Find all users with order count. Used by admin endpoints.
   */
  async findAll(): Promise<(PublicUserDto & { orderCount: number })[]> {
    const users = await this.userModel.find().populate('addresses').exec();

    // Get order counts for all users
    const userIds = users.map((user) => user._id.toString());
    const orderCounts = await this.getOrderCountsForUsers(userIds);

    return users.map((user) => ({
      ...this.toPublic(user),
      orderCount: orderCounts.get(user._id.toString()) || 0,
    }));
  }

  /**
   * Find all users with pagination and order count. Used by admin endpoints.
   */
  async findAllPaginated(query?: any): Promise<{
    records: (PublicUserDto & { orderCount: number })[];
    pagination: {
      totalRecords: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  }> {
    const page = query && query.page && +query.page > 0 ? +query.page : 1;
    const perpage = query && query.perpage && +query.perpage > 0 ? +query.perpage : 10;
    const skip = (page - 1) * perpage;

    const [users, totalRecords] = await Promise.all([
      this.userModel.find().populate('addresses').skip(skip).limit(perpage).exec(),
      this.userModel.countDocuments(),
    ]);

    if (users.length === 0) {
      return {
        records: [],
        pagination: {
          totalRecords: 0,
          page,
          limit: perpage,
          totalPages: 1,
        },
      };
    }

    // Get order counts for all users
    const userIds = users.map((user) => user._id.toString());
    const orderCounts = await this.getOrderCountsForUsers(userIds);

    const records = users.map((user) => ({
      ...this.toPublic(user),
      orderCount: orderCounts.get(user._id.toString()) || 0,
    }));

    return {
      records,
      pagination: {
        totalRecords,
        page,
        limit: perpage,
        totalPages: Math.ceil(totalRecords / perpage) || 1,
      },
    };
  }

  /**
   * Get order counts for multiple users
   */
  private async getOrderCountsForUsers(userIds: string[]): Promise<Map<string, number>> {
    // Import Order model dynamically to avoid circular dependency
    const orderModel = this.userModel.db.model('Order');

    const pipeline = [
      {
        $match: {
          userId: { $in: userIds.map((id) => new Types.ObjectId(id)) },
        },
      },
      {
        $group: {
          _id: '$userId',
          count: { $sum: 1 },
        },
      },
    ];

    const results = await orderModel.aggregate(pipeline).exec();
    const orderCountMap = new Map<string, number>();

    results.forEach((result) => {
      orderCountMap.set(result._id.toString(), result.count);
    });

    return orderCountMap;
  }

  /**
   * Convert a Mongoose user doc to PublicUserDto using the schema's toJSON transform.
   */
  toPublic(userDoc: UserDocument): PublicUserDto {
    const plain = userDoc.toJSON ? userDoc.toJSON() : userDoc;
    return plainToInstance(PublicUserDto, plain, { excludeExtraneousValues: true });
  }

  /**
   * Find user and include passwordHash (select +passwordHash)
   */
  async findByPhoneWithPassword(phoneE164: string) {
    return this.userModel.findOne({ phoneE164 }).select('+passwordHash').exec();
  }

  /**
   * Find user and include passwordHash (select +passwordHash)
   */
  async findByEmailWithPassword(email: string) {
    return this.userModel.findOne({ email }).select('+passwordHash').exec();
  }

  /**
   * Find user by id and include passwordHash (select +passwordHash)
   */
  async findByIdWithPassword(id: string) {
    return this.userModel.findById(id).select('+passwordHash').exec();
  }

  /**
   * Set passwordHash for user (hashing done in caller or here).
   */
  async setPasswordHash(userId: string, passwordHash: string) {
    const updated = await this.userModel
      .findByIdAndUpdate(userId, { $set: { passwordHash } }, { new: true })
      .select('+passwordHash')
      .exec();
    if (!updated) throw new NotFoundException('User not found');
    return updated;
  }

  /**
   * Create user with passwordHash (if user doesn't exist).
   * Returns public projection (or you can return doc with password by selecting).
   */
  async createWithPassword(createDto: any, passwordHash: string) {
    try {
      // Try to find existing by phone
      const existing = await this.userModel.findOne({ phoneE164: createDto.phoneE164 }).exec();
      if (existing) {
        // If exists and already has a passwordHash -> caller should handle conflict
        if (existing.passwordHash) {
          throw new BadRequestException('User already registered with password');
        }
        // otherwise set passwordHash and optionally update email
        existing.passwordHash = passwordHash;
        if (createDto.email) existing.email = createDto.email;
        await existing.save();
        // Ensure notifications defaults exist
        try {
          await this.notificationsService.updateUserNotifications(existing._id.toString(), {});
        } catch (e: any) {
          this.logger.warn(
            `Failed to initialize notifications for user ${existing._id}: ${
              e && typeof e === 'object' && 'message' in e ? (e as any).message : e
            }`
          );
        }

        // Create system notification for admin about user registration with password
        try {
          const userRoles = existing.roles || ['client'];
          const isVendor = userRoles.includes(UserRole.VENDOR);

          await this.createAdminNotifications({
            notificationType: isVendor
              ? NotificationType.NEW_VENDOR_REGISTERED
              : NotificationType.NEW_USER_REGISTERED,
            title: isVendor ? 'Vendor Registration Completed' : 'User Registration Completed',
            message: `${isVendor ? 'Vendor' : 'User'} ${
              existing.phoneE164
            } completed registration with password`,
            relatedUserId: existing._id.toString(),
            metadata: {
              userRole: userRoles[0],
              registrationType: 'password',
              phoneE164: existing.phoneE164,
              email: createDto.email || existing.email || null,
            },
            priority: isVendor ? NotificationPriority.HIGH : NotificationPriority.NORMAL,
          });
        } catch (e: any) {
          this.logger.warn(
            `Failed to create system notification for user registration completion ${
              existing._id
            }: ${e && typeof e === 'object' && 'message' in e ? (e as any).message : e}`
          );
        }

        return this.toPublic(existing as any);
      }

      const created = await this.userModel.create({
        phoneE164: createDto.phoneE164,
        email: createDto.email,
        passwordHash,
        roles: createDto.roles ?? undefined,
        metadata: createDto.metadata ?? undefined,
        registrationType: createDto.registrationType ?? undefined,
      });
      try {
        await this.notificationsService.updateUserNotifications(created._id.toString(), {});
      } catch (e: any) {
        this.logger.warn(
          `Failed to initialize notifications for user ${created._id}: ${
            e && typeof e === 'object' && 'message' in e ? (e as any).message : e
          }`
        );
      }

      // Create system notification for admin about new user registration with password
      try {
        const userRoles = created.roles || ['client'];
        const isVendor = userRoles.includes(UserRole.VENDOR);

        await this.createAdminNotifications({
          notificationType: isVendor
            ? NotificationType.NEW_VENDOR_REGISTERED
            : NotificationType.NEW_USER_REGISTERED,
          title: isVendor ? 'New Vendor Registration' : 'New User Registration',
          message: `New ${isVendor ? 'vendor' : 'user'} registered with phone ${
            createDto.phoneE164
          }${createDto.email ? ` and email ${createDto.email}` : ''}`,
          relatedUserId: created._id.toString(),
          metadata: {
            userRole: userRoles[0],
            registrationType: 'password',
            phoneE164: createDto.phoneE164,
            email: createDto.email || null,
          },
          priority: isVendor ? NotificationPriority.HIGH : NotificationPriority.NORMAL,
        });
      } catch (e: any) {
        this.logger.warn(
          `Failed to create system notification for user registration ${created._id}: ${
            e && typeof e === 'object' && 'message' in e ? (e as any).message : e
          }`
        );
      }

      return this.toPublic(created as any);
    } catch (error: any) {
      this.handleDuplicateKeyError(error);
    }
  }

  /**
   * Find all users with sub_admin role
   */
  async findAllSubAdmins(): Promise<PublicUserDto[]> {
    const users = await this.userModel
      .find({ roles: UserRole.SUB_ADMIN })
      .populate('addresses')
      .exec();
    return users.map((user) => this.toPublic(user));
  }

  /**
   * Find all users with sub_admin role with pagination
   */
  async findAllSubAdminsPaginated(query?: any): Promise<{
    records: PublicUserDto[];
    pagination: {
      totalRecords: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  }> {
    const page = query && query.page && +query.page > 0 ? +query.page : 1;
    const perpage = query && query.perpage && +query.perpage > 0 ? +query.perpage : 10;
    const skip = (page - 1) * perpage;

    const [users, totalRecords] = await Promise.all([
      this.userModel
        .find({ roles: UserRole.SUB_ADMIN })
        .populate('addresses')
        .skip(skip)
        .limit(perpage)
        .exec(),
      this.userModel.countDocuments({ roles: UserRole.SUB_ADMIN }),
    ]);

    if (users.length === 0) {
      return {
        records: [],
        pagination: {
          totalRecords: 0,
          page,
          limit: perpage,
          totalPages: 1,
        },
      };
    }

    const records = users.map((user) => this.toPublic(user));

    return {
      records,
      pagination: {
        totalRecords,
        page,
        limit: perpage,
        totalPages: Math.ceil(totalRecords / perpage) || 1,
      },
    };
  }

  /**
   * Create a new sub-admin user with password
   */
  async createSubAdmin(createSubAdminDto: any, passwordHash: string): Promise<PublicUserDto> {
    try {
      // Check if user already exists by phone or email
      const existingByPhone = await this.userModel
        .findOne({ phoneE164: createSubAdminDto.phoneE164 })
        .exec();
      const existingByEmail = await this.userModel
        .findOne({ email: createSubAdminDto.email })
        .exec();

      if (existingByPhone || existingByEmail) {
        throw new ConflictException('User already exists with this phone or email');
      }

      const created = await this.userModel.create({
        phoneE164: createSubAdminDto.phoneE164,
        email: createSubAdminDto.email,
        passwordHash,
        roles: [UserRole.SUB_ADMIN],
        status: UserStatus.ACTIVE,
        registrationType: 'email',
        phoneVerifiedAt: new Date(),
        emailVerifiedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      this.logger.log(
        `Created sub-admin user ${created._id} (phone=${createSubAdminDto.phoneE164}, email=${createSubAdminDto.email})`
      );

      // Ensure default notifications document exists
      try {
        await this.notificationsService.updateUserNotifications(created._id.toString(), {});
      } catch (e: any) {
        this.logger.warn(
          `Failed to initialize notifications for sub-admin user ${created._id}: ${
            e && typeof e === 'object' && 'message' in e ? (e as any).message : e
          }`
        );
      }

      return this.toPublic(created);
    } catch (error: any) {
      this.handleDuplicateKeyError(error);
    }
  }

  /**
   * Delete user by id (admin only)
   */
  async deleteUser(id: string): Promise<{ message: string }> {
    const deleted = await this.userModel.findByIdAndDelete(id).exec();
    if (!deleted) {
      throw new NotFoundException('User not found');
    }
    this.logger.log(`Deleted user ${id}`);
    return { message: 'User deleted successfully' };
  }

  async findByRole(role: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ roles: role }).exec();
  }
}
