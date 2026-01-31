import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  VendorSubscription,
  VendorSubscriptionDocument,
  SubscriptionPlan,
  SubscriptionPlanDocument,
  SubscriptionAuditLog,
  SubscriptionAuditLogDocument,
} from '../schemas';
import { AdminCreateVendorSubscriptionDto } from '../dto/admin-create-vendor-subscription.dto';
import { AdminUpdateVendorSubscriptionDto } from '../dto/admin-update-vendor-subscription.dto';
import { AdminVendorSubscriptionQueryDto } from '../dto/admin-vendor-subscription-query.dto';
import {
  AdminVendorSubscriptionResponseDto,
  AdminVendorSubscriptionListResponseDto,
  AdminVendorSubscriptionStatsDto,
} from '../dto/admin-vendor-subscription-response.dto';
import { AuditAction } from '../enums/audit-action.enum';

@Injectable()
export class AdminVendorSubscriptionsService {
  private readonly logger = new Logger(AdminVendorSubscriptionsService.name);

  constructor(
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>,
    @InjectModel(SubscriptionPlan.name)
    private planModel: Model<SubscriptionPlanDocument>,
    @InjectModel(SubscriptionAuditLog.name)
    private auditLogModel: Model<SubscriptionAuditLogDocument>
  ) {}

  /**
   * Create a new vendor subscription (Admin only)
   */
  async create(
    createDto: AdminCreateVendorSubscriptionDto,
    adminId: string
  ): Promise<AdminVendorSubscriptionResponseDto> {
    this.logger.log(`Admin ${adminId} creating subscription for vendor ${createDto.vendor_id}`);

    // Validate that the plan exists
    const plan = await this.planModel.findById(createDto.plan_id);
    if (!plan) {
      throw new NotFoundException('Subscription plan not found');
    }

    // Check if vendor already has an active subscription
    const existingSubscription = await this.subscriptionModel.findOne({
      vendor_id: createDto.vendor_id,
      status: { $in: ['trialing', 'active', 'past_due'] },
    });

    if (existingSubscription) {
      throw new ConflictException(
        'Vendor already has an active subscription. Cancel or expire the existing subscription first.'
      );
    }

    // Convert date strings to Date objects
    const subscriptionData = {
      ...createDto,
      start_date: new Date(createDto.start_date),
      trial_starts_at: createDto.trial_starts_at ? new Date(createDto.trial_starts_at) : undefined,
      trial_ends_at: createDto.trial_ends_at ? new Date(createDto.trial_ends_at) : undefined,
      current_period_start: new Date(createDto.current_period_start),
      current_period_end: new Date(createDto.current_period_end),
      next_billing_date: createDto.next_billing_date
        ? new Date(createDto.next_billing_date)
        : undefined,
      last_payment_attempt: createDto.last_payment_attempt
        ? new Date(createDto.last_payment_attempt)
        : undefined,
      grace_period_end: createDto.grace_period_end
        ? new Date(createDto.grace_period_end)
        : undefined,
      pending_payment_created_at: createDto.pending_payment_created_at
        ? new Date(createDto.pending_payment_created_at)
        : undefined,
      cancellation_requested_at: createDto.cancellation_requested_at
        ? new Date(createDto.cancellation_requested_at)
        : undefined,
      created_by: adminId,
      updated_by: adminId,
    };

    const subscription = new this.subscriptionModel(subscriptionData);
    await subscription.save();

    // Create audit log
    await this.createAuditLog({
      subscription_id: (subscription._id as any).toString(),
      vendor_id: createDto.vendor_id,
      action: AuditAction.SUBSCRIPTION_CREATED,
      details: {
        plan_id: createDto.plan_id,
        status: createDto.status,
        billing_cycle: createDto.billing_cycle,
        created_by_admin: true,
      },
      performed_by: adminId,
    });

    return this.transformToResponseDto(subscription.toObject());
  }

  /**
   * Get all vendor subscriptions with filtering and pagination
   */
  async findAll(
    query: AdminVendorSubscriptionQueryDto
  ): Promise<AdminVendorSubscriptionListResponseDto> {
    const {
      page = 1,
      limit = 20,
      sort_by = 'createdAt',
      sort_order = 'desc',
      include_vendor = false,
      include_plan = false,
      ...filters
    } = query;

    // Build filter query
    const filterQuery = this.buildFilterQuery(filters);

    // Build sort object
    const sortObj: Record<string, 1 | -1> = {};
    sortObj[sort_by] = sort_order === 'asc' ? 1 : -1;

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Execute query with population if needed
    let dbQuery = this.subscriptionModel.find(filterQuery).sort(sortObj).skip(skip).limit(limit);

    if (include_vendor) {
      dbQuery = dbQuery.populate('vendor_id', 'id email name phone status createdAt');
    }

    if (include_plan) {
      dbQuery = dbQuery.populate(
        'plan_id',
        'id name type description monthly_price yearly_price features status'
      );
    }

    const subscriptions = await dbQuery.exec();

    // Get total count
    const totalCount = await this.subscriptionModel.countDocuments(filterQuery);

    // Calculate pagination info
    const totalPages = Math.ceil(totalCount / limit);
    const hasNextPage = page < totalPages;
    const hasPrevPage = page > 1;

    return {
      subscriptions: subscriptions.map((sub: any) => this.transformToResponseDto(sub.toObject())),
      total: totalCount,
      page,
      limit,
      totalPages,
      hasNextPage,
      hasPrevPage,
    };
  }

  /**
   * Get a single vendor subscription by ID
   */
  async findOne(
    id: string,
    includeVendor = false,
    includePlan = false
  ): Promise<AdminVendorSubscriptionResponseDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid subscription ID');
    }

    let query = this.subscriptionModel.findById(id);

    if (includeVendor) {
      query = query.populate('vendor_id', 'id email name phone status createdAt');
    }

    if (includePlan) {
      query = query.populate(
        'plan_id',
        'id name type description monthly_price yearly_price features status'
      );
    }

    const subscription = await query.exec();

    if (!subscription) {
      throw new NotFoundException('Vendor subscription not found');
    }

    return this.transformToResponseDto(subscription.toObject());
  }

  /**
   * Update a vendor subscription
   */
  async update(
    id: string,
    updateDto: AdminUpdateVendorSubscriptionDto,
    adminId: string
  ): Promise<AdminVendorSubscriptionResponseDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid subscription ID');
    }

    const subscription = await this.subscriptionModel.findById(id);
    if (!subscription) {
      throw new NotFoundException('Vendor subscription not found');
    }

    // If plan is being changed, validate the new plan exists
    if (updateDto.plan_id && updateDto.plan_id !== subscription.plan_id.toString()) {
      const plan = await this.planModel.findById(updateDto.plan_id);
      if (!plan) {
        throw new NotFoundException('New subscription plan not found');
      }
    }

    // Convert date strings to Date objects
    const updateData: Record<string, any> = { ...updateDto };
    const dateFields = [
      'start_date',
      'trial_starts_at',
      'trial_ends_at',
      'current_period_start',
      'current_period_end',
      'next_billing_date',
      'last_payment_attempt',
      'grace_period_end',
      'pending_payment_created_at',
      'cancellation_requested_at',
    ];

    dateFields.forEach((field) => {
      if (updateData[field]) {
        updateData[field] = new Date(updateData[field]);
      }
    });

    updateData.updated_by = adminId;

    // Store original values for audit
    const originalValues = subscription.toObject();

    // Update subscription
    Object.assign(subscription, updateData);
    await subscription.save();

    // Create audit log
    await this.createAuditLog({
      subscription_id: id,
      vendor_id: subscription.vendor_id.toString(),
      action: AuditAction.SUBSCRIPTION_UPDATED,
      details: {
        updated_fields: Object.keys(updateDto),
        original_values: this.extractChangedFields(originalValues, updateDto),
        new_values: updateDto,
        updated_by_admin: true,
      },
      performed_by: adminId,
    });

    return this.transformToResponseDto(subscription.toObject());
  }

  /**
   * Delete a vendor subscription
   */
  async remove(id: string, adminId: string): Promise<void> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid subscription ID');
    }

    const subscription = await this.subscriptionModel.findById(id);
    if (!subscription) {
      throw new NotFoundException('Vendor subscription not found');
    }

    // Create audit log before deletion
    await this.createAuditLog({
      subscription_id: id,
      vendor_id: subscription.vendor_id.toString(),
      action: AuditAction.SUBSCRIPTION_DELETED,
      details: {
        deleted_subscription: subscription.toObject(),
        deleted_by_admin: true,
      },
      performed_by: adminId,
    });

    await this.subscriptionModel.findByIdAndDelete(id);

    this.logger.log(`Admin ${adminId} deleted subscription ${id}`);
  }

  /**
   * Get subscription statistics
   */
  async getStats(): Promise<AdminVendorSubscriptionStatsDto> {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const [
      statusCounts,
      mrrData,
      newSubscriptionsThisMonth,
      canceledSubscriptionsThisMonth,
      totalSubscriptionsLastMonth,
    ] = await Promise.all([
      // Status counts
      this.subscriptionModel.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            totalAmount: { $sum: '$next_billing_amount' },
          },
        },
      ]),

      // MRR calculation
      this.subscriptionModel.aggregate([
        {
          $match: {
            status: { $in: ['active', 'trialing'] },
          },
        },
        {
          $group: {
            _id: null,
            totalMRR: {
              $sum: {
                $cond: [
                  { $eq: ['$billing_cycle', 'monthly'] },
                  '$next_billing_amount',
                  { $divide: ['$next_billing_amount', 12] },
                ],
              },
            },
            avgSubscriptionValue: { $avg: '$next_billing_amount' },
            count: { $sum: 1 },
          },
        },
      ]) as Promise<
        Array<{ _id: null; totalMRR: number; avgSubscriptionValue: number; count: number }>
      >,

      // New subscriptions this month
      this.subscriptionModel.countDocuments({
        createdAt: { $gte: startOfMonth },
      }),

      // Canceled subscriptions this month
      this.subscriptionModel.countDocuments({
        status: 'canceled',
        cancellation_requested_at: { $gte: startOfMonth },
      }),

      // Total subscriptions last month (for churn calculation)
      this.subscriptionModel.countDocuments({
        createdAt: { $lt: startOfMonth, $gte: startOfLastMonth },
      }),
    ]);

    // Process status counts
    const statusMap = statusCounts.reduce((acc: Record<string, number>, item: any) => {
      acc[item._id] = item.count;
      return acc;
    }, {} as Record<string, number>);

    // Calculate churn rate
    const churnRate =
      totalSubscriptionsLastMonth > 0
        ? (canceledSubscriptionsThisMonth / totalSubscriptionsLastMonth) * 100
        : 0;

    const mrrResult = mrrData[0] || { totalMRR: 0, avgSubscriptionValue: 0, count: 0 };

    return {
      total_subscriptions: Object.values(statusMap).reduce((sum, count) => sum + count, 0),
      active_subscriptions: statusMap.active || 0,
      trialing_subscriptions: statusMap.trialing || 0,
      past_due_subscriptions: statusMap.past_due || 0,
      canceled_subscriptions: statusMap.canceled || 0,
      expired_subscriptions: statusMap.expired || 0,
      paused_subscriptions: statusMap.paused || 0,
      total_mrr: Math.round(mrrResult.totalMRR * 100) / 100,
      average_subscription_value: Math.round(mrrResult.avgSubscriptionValue * 100) / 100,
      new_subscriptions_this_month: newSubscriptionsThisMonth,
      canceled_subscriptions_this_month: canceledSubscriptionsThisMonth,
      churn_rate: Math.round(churnRate * 100) / 100,
    };
  }

  /**
   * Build filter query from query parameters
   */
  private buildFilterQuery(filters: Partial<AdminVendorSubscriptionQueryDto>): Record<string, any> {
    const query: Record<string, any> = {};

    // Direct field filters
    if (filters.vendor_id) query.vendor_id = new Types.ObjectId(filters.vendor_id);
    if (filters.plan_id) query.plan_id = new Types.ObjectId(filters.plan_id);
    if (filters.status) query.status = filters.status;
    if (filters.billing_cycle) query.billing_cycle = filters.billing_cycle;
    if (filters.billing_strategy) query.billing_strategy = filters.billing_strategy;
    if (typeof filters.auto_renew === 'boolean') query.auto_renew = filters.auto_renew;
    if (typeof filters.cancel_at_period_end === 'boolean')
      query.cancel_at_period_end = filters.cancel_at_period_end;

    // Date range filters
    if (filters.created_after || filters.created_before) {
      query.createdAt = {};
      if (filters.created_after) query.createdAt.$gte = new Date(filters.created_after);
      if (filters.created_before) query.createdAt.$lte = new Date(filters.created_before);
    }

    if (filters.trial_ends_after || filters.trial_ends_before) {
      query.trial_ends_at = {};
      if (filters.trial_ends_after) query.trial_ends_at.$gte = new Date(filters.trial_ends_after);
      if (filters.trial_ends_before) query.trial_ends_at.$lte = new Date(filters.trial_ends_before);
    }

    if (filters.next_billing_after || filters.next_billing_before) {
      query.next_billing_date = {};
      if (filters.next_billing_after)
        query.next_billing_date.$gte = new Date(filters.next_billing_after);
      if (filters.next_billing_before)
        query.next_billing_date.$lte = new Date(filters.next_billing_before);
    }

    // Failed payment count range
    if (
      typeof filters.min_failed_payments === 'number' ||
      typeof filters.max_failed_payments === 'number'
    ) {
      query.failed_payment_count = {};
      if (typeof filters.min_failed_payments === 'number')
        query.failed_payment_count.$gte = filters.min_failed_payments;
      if (typeof filters.max_failed_payments === 'number')
        query.failed_payment_count.$lte = filters.max_failed_payments;
    }

    return query;
  }

  /**
   * Transform subscription document to response DTO
   */
  private transformToResponseDto(subscription: any): AdminVendorSubscriptionResponseDto {
    const transformed: Record<string, any> = {
      id: subscription._id?.toString() || subscription.id,
      vendor_id: subscription.vendor_id?.toString() || subscription.vendor_id,
      plan_id: subscription.plan_id?.toString() || subscription.plan_id,
      status: subscription.status,
      start_date: subscription.start_date,
      trial_starts_at: subscription.trial_starts_at,
      trial_ends_at: subscription.trial_ends_at,
      current_period_start: subscription.current_period_start,
      current_period_end: subscription.current_period_end,
      billing_cycle: subscription.billing_cycle,
      auto_renew: subscription.auto_renew,
      cancel_at_period_end: subscription.cancel_at_period_end,
      cancellation_requested_at: subscription.cancellation_requested_at,
      cancellation_reason: subscription.cancellation_reason,
      myfatoorah_subscription_id: subscription.myfatoorah_subscription_id,
      myfatoorah_customer_id: subscription.myfatoorah_customer_id,
      payment_method_id: subscription.payment_method_id,
      billing_strategy: subscription.billing_strategy,
      next_billing_date: subscription.next_billing_date,
      next_billing_amount: subscription.next_billing_amount,
      failed_payment_count: subscription.failed_payment_count,
      last_payment_attempt: subscription.last_payment_attempt,
      grace_period_end: subscription.grace_period_end,
      pending_payment_url: subscription.pending_payment_url,
      pending_payment_invoice_id: subscription.pending_payment_invoice_id,
      pending_payment_created_at: subscription.pending_payment_created_at,
      previous_plan_id: subscription.previous_plan_id?.toString(),
      proration_amount: subscription.proration_amount,
      metadata: subscription.metadata,
      created_by: subscription.created_by?.toString() || subscription.created_by,
      updated_by: subscription.updated_by?.toString(),
      createdAt: subscription.createdAt,
      updatedAt: subscription.updatedAt,
    };

    // Add populated data if available
    if (subscription.vendor_details) {
      transformed.vendor_details = subscription.vendor_details;
    }

    if (subscription.plan_details) {
      transformed.plan_details = subscription.plan_details;
    }

    // Add virtual fields if available
    if (typeof subscription.is_in_trial !== 'undefined') {
      transformed.is_in_trial = subscription.is_in_trial;
    }

    if (typeof subscription.is_in_grace_period !== 'undefined') {
      transformed.is_in_grace_period = subscription.is_in_grace_period;
    }

    if (typeof subscription.trial_days_remaining !== 'undefined') {
      transformed.trial_days_remaining = subscription.trial_days_remaining;
    }

    return transformed as AdminVendorSubscriptionResponseDto;
  }

  /**
   * Create audit log entry
   */
  private async createAuditLog(logData: {
    subscription_id: string;
    vendor_id: string;
    action: AuditAction;
    details: Record<string, any>;
    performed_by: string;
  }): Promise<void> {
    try {
      const auditLog = new this.auditLogModel({
        ...logData,
        timestamp: new Date(),
      });
      await auditLog.save();
    } catch (error) {
      this.logger.error('Failed to create audit log:', error);
      // Don't throw error to avoid breaking the main operation
    }
  }

  /**
   * Extract changed fields for audit logging
   */
  private extractChangedFields(
    original: Record<string, any>,
    updates: Record<string, any>
  ): Record<string, any> {
    const changed: Record<string, unknown> = {};
    Object.keys(updates).forEach((key) => {
      if (original[key] !== updates[key]) {
        changed[key] = original[key];
      }
    });
    return changed;
  }
}
