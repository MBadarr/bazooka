import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { toObjectId } from '../common/utils/objectid.util';
import {
  Order,
  OrderDocument,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShipmentStatus,
  FeeType,
} from './schemas/order.schema';
import {
  Promotion,
  PromotionDocument,
  DiscountType,
  PromotionTargetType,
} from '../promotions/schemas/promotions.schema';
import { CreateOrderDto, OrderItemDto } from './dto/create-order.dto';
import { LoyaltyDiscountDto } from './dto/loyalty-discount.dto';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import { CouponsService } from '../coupons';
import { ApplyCouponDto, CartItemDto } from '../coupons';
import { Coupon, CouponDocument } from '../coupons/schemas/coupon.schema';
import { CouponUsage, CouponUsageDocument } from '../coupons/schemas/coupon-usage.schema';
import { Vendor, VendorDocument } from '../vendors/schemas/vendor.schema';
import { UserPointsService } from '../loyalty/loyalty.service';
import { UserPoints } from '../loyalty/schema/user-points.schema';
import { UserPointsHistory } from '../loyalty/schema/points-transaction.schema';
import { NotificationsService } from '../notifications/notifications.service';
import {
  RecipientType,
  NotificationType,
  NotificationPriority,
} from '../notifications/schemas/system-notification.schema';
import { UserRole } from '../users/schemas/user.enums';
import { Notification, NotificationDocument } from '../notifications/schemas/notification.schema';
import { google } from 'googleapis';
import axios from 'axios';
import * as path from 'path';
import { PayoutPolicies } from '../payout-policies/schemas/payout-policies.schema';
import { PayoutPoliciesService } from '../payout-policies/payout-policies.service';
import { PointsConversionRate } from '../points-conversion-rate/schemas/points-conversion-rate.schema';
// Removed local toObjectId function - using utility instead

function genOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `BZ-${rand}`;
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);
  private readonly PROJECT_ID = 'buissness-13bba';
  private readonly SERVICE_ACCOUNT_PATH = path.join(process.cwd(), 'service-account-key.json');
  private readonly PayoutPolicies!: Model<PayoutPolicies>;

  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<OrderDocument>,
    @InjectModel(Product.name) private readonly productModel: Model<ProductDocument>,
    @InjectModel(Promotion.name) private readonly promotionModel: Model<PromotionDocument>,
    @InjectModel(Vendor.name) private readonly vendorModel: Model<VendorDocument>,
    @InjectModel(Coupon.name) private readonly couponModel: Model<CouponDocument>,
    @InjectModel(CouponUsage.name) private readonly couponUsageModel: Model<CouponUsageDocument>,
    @InjectModel(UserPoints.name) private readonly userPointsModel: Model<UserPoints>,
    @InjectModel(UserPointsHistory.name)
    private readonly userPointsHistoryModel: Model<UserPointsHistory>,
    @InjectModel(PointsConversionRate.name)
    private readonly pointsConversionRateModel: Model<PointsConversionRate>,
    @InjectModel(Notification.name) private readonly notificationModel: Model<NotificationDocument>,
    private readonly couponsService: CouponsService,
    private readonly userPointsService: UserPointsService,
    private readonly notificationsService: NotificationsService,
    @InjectModel(PayoutPolicies.name) payoutPoliciesModel: Model<PayoutPolicies>,
    private readonly payoutPoliciesService: PayoutPoliciesService
  ) {
    this.PayoutPolicies = payoutPoliciesModel;
  }

  private getTaxRatePercent(): number {
    const enabled = String(process.env.ENABLE_TAX || '').toLowerCase() === 'true';
    if (!enabled) return 0;
    const v = Number(process.env.TAX_RATE_PERCENT);
    return Number.isFinite(v) && v >= 0 ? v : 0;
  }

  /**
   * Get all admin and sub-admin user IDs for system notifications
   */
  private async getAdminUserIds(): Promise<string[]> {
    try {
      // Import User model dynamically to avoid circular dependency
      const userModel = this.orderModel.db.model('User');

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
    relatedOrderId?: string;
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
        relatedOrderId: notificationData.relatedOrderId,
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
   * Create notification for vendor about new order
   */
  private async createVendorOrderNotification(order: any, vendor: any): Promise<void> {
    try {
      if (!vendor?.userId) {
        this.logger.warn('Vendor userId not found for order notification');
        return;
      }

      await this.notificationsService.createSystemNotification({
        recipientType: RecipientType.VENDOR,
        recipientId: vendor.userId.toString(),
        notificationType: NotificationType.ORDER_RECEIVED,
        title: 'New Order Received',
        message: `You have received a new order #${order.orderNumber}`,
        relatedOrderId: order._id.toString(),
        metadata: {
          orderNumber: order.orderNumber,
          orderValue: order.totals?.totalPayableCents || 0,
          currency: order.currency || 'KWD',
          itemCount: order.items?.length || 0,
        },
        priority: NotificationPriority.HIGH,
      });
    } catch (error) {
      this.logger.warn('Failed to create vendor order notification:', error);
    }
  }

  /**
   * Create notification for client about order status change
   */
  private async createClientOrderStatusNotification(
    order: any,
    newStatus: OrderStatus
  ): Promise<void> {
    try {
      const statusMessages: Record<string, string> = {
        [OrderStatus.CONFIRMED]: 'Your order has been confirmed',
        [OrderStatus.PACKING]: 'Your order is being packed',
        [OrderStatus.PICKING]: 'Your order is being picked',
        [OrderStatus.SHIPPING]: 'Your order has been shipped',
        [OrderStatus.DELIVERING]: 'Your order is out for delivery',
        [OrderStatus.DELIVERED]: 'Your order has been delivered',
        [OrderStatus.CANCELLED]: 'Your order has been cancelled',
        [OrderStatus.COMPLETED]: 'Your order has been completed',
        [OrderStatus.ON_HOLD]: 'Your order is on hold',
        [OrderStatus.FAILED]: 'Your order has failed',
        [OrderStatus.REFUNDED]: 'Your order has been refunded',
        [OrderStatus.RETURNED]: 'Your order has been returned',
        [OrderStatus.REFUND_REQUESTED]: 'Refund has been requested for your order',
        [OrderStatus.REFUND_APPROVED]: 'Refund has been approved for your order',
        [OrderStatus.REFUND_REJECTED]: 'Refund has been rejected for your order',
      };

      const message =
        statusMessages[newStatus] || `Your order status has been updated to ${newStatus}`;

      await this.notificationsService.createSystemNotification({
        recipientType: RecipientType.CLIENT,
        recipientId: order.userId.toString(),
        notificationType: NotificationType.ORDER_STATUS_CHANGED,
        title: 'Order Status Update',
        message: `${message} - Order #${order.orderNumber}`,
        relatedOrderId: order._id.toString(),
        metadata: {
          orderNumber: order.orderNumber,
          newStatus: newStatus,
          orderValue: order.totals?.totalPayableCents || 0,
          currency: order.currency || 'KWD',
        },
        priority: NotificationPriority.NORMAL,
      });
    } catch (error) {
      this.logger.warn('Failed to create client order status notification:', error);
    }
  }

  private getMinorUnit(currency?: string): number {
    const cur = (currency || 'KWD').toUpperCase();
    switch (cur) {
      case 'KWD':
        return 100; // cents (changed from 1000 fils to 100 cents)
      default:
        return 100; // generic fallback
    }
  }

  private isEnabled(envKey: string, defaultVal = false): boolean {
    const raw = process.env[envKey];
    if (raw == null) return defaultVal;
    return String(raw).toLowerCase() === 'true' || String(raw) === '1';
  }

  private toMinor(amount: number, currency?: string): number {
    const mu = this.getMinorUnit(currency);
    return Math.round(Math.max(0, amount) * mu);
  }

  /**
   * Track coupon usage after successful order creation
   */
  private async trackCouponUsageAfterOrder(
    coupon: any,
    userId: string,
    discountAmount: number
  ): Promise<void> {
    // Update global usage count
    await this.couponModel.findByIdAndUpdate((coupon as any)._id, { $inc: { usageCount: 1 } });

    // Update user-specific usage
    await this.couponUsageModel.findOneAndUpdate(
      {
        couponId: (coupon as any)._id,
        userId: toObjectId(userId),
      },
      {
        $inc: {
          usageCount: 1,
          totalDiscountAmount: discountAmount,
        },
        $set: {
          couponCode: coupon.code,
          lastUsedAt: new Date(),
        },
      },
      { upsert: true }
    );
  }

  /**
   * Clean up orphaned coupon usage records for failed orders
   * This method can be called to fix existing data issues
   */
  async cleanupOrphanedCouponUsage(userId: string, couponCode: string): Promise<void> {
    try {
      const coupon = await this.couponsService.findByCode(couponCode);

      // Check if user has any successful orders with this coupon
      const successfulOrders = await this.orderModel
        .find({
          userId: toObjectId(userId),
          couponCode: couponCode,
          orderStatus: { $in: ['CREATED', 'CONFIRMED', 'DELIVERED', 'COMPLETED'] },
        })
        .countDocuments();

      // Get current usage count
      const userUsage = await this.couponsService.getUserCouponUsage(
        userId,
        (coupon as any)._id.toString()
      );
      const currentUsage = userUsage.length > 0 ? userUsage[0].usageCount : 0;

      // If usage count is higher than successful orders, reset it
      if (currentUsage > successfulOrders) {
        await this.couponUsageModel.findOneAndUpdate(
          {
            couponId: (coupon as any)._id,
            userId: toObjectId(userId),
          },
          {
            $set: {
              usageCount: successfulOrders,
            },
          }
        );

        // Also update global usage count
        const totalSuccessfulUsage = await this.orderModel
          .find({
            couponCode: couponCode,
            orderStatus: { $in: ['CREATED', 'CONFIRMED', 'DELIVERED', 'COMPLETED'] },
          })
          .countDocuments();

        await this.couponModel.findByIdAndUpdate((coupon as any)._id, {
          $set: { usageCount: totalSuccessfulUsage },
        });

        console.log(
          `Cleaned up coupon usage for user ${userId}, coupon ${couponCode}. Reset from ${currentUsage} to ${successfulOrders}`
        );
      }
    } catch (error) {
      console.error('Error cleaning up orphaned coupon usage:', error);
      throw error;
    }
  }

  /**
   * Distribute order-level discounts proportionally to items
   */
  private distributeOrderDiscountsToItems(
    items: OrderItemDto[],
    couponDiscountCents: number,
    loyaltyDiscountCents: number,
    subtotalCents: number
  ): void {
    for (const item of items) {
      const itemTotal = item.unitPriceCents * item.quantity;
      const itemRatio = itemTotal / subtotalCents;

      // Distribute coupon discount proportionally
      if (couponDiscountCents > 0) {
        const itemCouponDiscount = Math.round(couponDiscountCents * itemRatio);
        item.couponDiscountedPrice = (item.couponDiscountedPrice || 0) + itemCouponDiscount;
      }

      // Distribute loyalty discount proportionally
      if (loyaltyDiscountCents > 0) {
        const itemLoyaltyDiscount = Math.round(loyaltyDiscountCents * itemRatio);
        // Store loyalty discount in appliedGiftLoyaltyPointsAmount
        item.appliedGiftLoyaltyPointsAmount =
          (item.appliedGiftLoyaltyPointsAmount || 0) + itemLoyaltyDiscount;
      }
    }
  }

  /**
   * Validates the entire discount chain to ensure all discounts are properly applied
   * and don't exceed reasonable limits
   */
  private async validateDiscountChain(dto: CreateOrderDto): Promise<void> {
    // Validate promotions exist and are active
    for (const item of dto.items) {
      if (item.appliedPromotionId) {
        const promo = await this.promotionModel.findById(item.appliedPromotionId);
        if (!promo) {
          throw new BadRequestException(`Promotion ${item.appliedPromotionId} not found`);
        }
        // if (!(await this.isPromotionApplicable(promo, item))) {
        //   throw new BadRequestException(
        //     `Promotion ${item.appliedPromotionId} is not applicable to this item`
        //   );
        // }
      }
    }

    // Validate order-level coupon if provided
    if (dto.couponCode) {
      try {
        const coupon = await this.couponsService.findByCode(dto.couponCode);
        if (!coupon.isActive) {
          throw new BadRequestException('Coupon is not active');
        }

        const now = new Date();
        if (now < coupon.validFrom || now > coupon.validTo) {
          throw new BadRequestException('Coupon is not valid for current date');
        }
      } catch (error) {
        throw new BadRequestException('Invalid coupon code');
      }
    }

    // Validate loyalty points if provided
    if (dto.appliedLoyaltyPoints && dto.appliedLoyaltyPoints > 0) {
      const userPoints = await this.userPointsModel.findOne({ userId: dto.userId });
      if (!userPoints || userPoints.totalPoints < dto.appliedLoyaltyPoints) {
        throw new BadRequestException('Insufficient loyalty points');
      }
    }

    // Validate that total discounts don't exceed order value
    const subtotal = dto.items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0);
    const totalItemDiscounts = dto.items.reduce((sum, item) => {
      return (
        sum +
        (item.promotionDiscountedPrice || 0) +
        (item.couponDiscountedPrice || 0) +
        (item.discountCents || 0)
      );
    }, 0);

    if (totalItemDiscounts > subtotal) {
      throw new BadRequestException('Total item discounts cannot exceed order subtotal');
    }
  }

  private normalizeDtoAmounts(dto: CreateOrderDto) {
    // Force base currency
    dto.currency = 'KWD';
    const mu = this.getMinorUnit(dto.currency);

    // Normalize totals amounts if provided
    if (dto.totals) {
      if (typeof (dto.totals as any).shippingAmount === 'number') {
        dto.totals.shippingCents = this.toMinor((dto.totals as any).shippingAmount, dto.currency);
      }
      if (typeof (dto.totals as any).handlingAmount === 'number') {
        dto.totals.handlingCents = this.toMinor((dto.totals as any).handlingAmount, dto.currency);
      }
      if (typeof (dto.totals as any).subtotalAmount === 'number') {
        dto.totals.subtotalCents = this.toMinor((dto.totals as any).subtotalAmount, dto.currency);
      }
      if (typeof (dto.totals as any).totalDiscountAmount === 'number') {
        dto.totals.totalDiscountCents = this.toMinor(
          (dto.totals as any).totalDiscountAmount,
          dto.currency
        );
      }
      if (typeof (dto.totals as any).totalTaxAmount === 'number') {
        dto.totals.totalTaxCents = this.toMinor((dto.totals as any).totalTaxAmount, dto.currency);
      }
      if (typeof (dto.totals as any).totalPayableAmount === 'number') {
        dto.totals.totalPayableCents = this.toMinor(
          (dto.totals as any).totalPayableAmount,
          dto.currency
        );
      }
    }

    // Normalize item amounts if provided
    dto.items = (dto.items || []).map((it) => {
      const copy: any = { ...it };
      if (typeof (it as any).unitPriceAmount === 'number') {
        copy.unitPriceCents = this.toMinor((it as any).unitPriceAmount, dto.currency);
      }
      if (typeof (it as any).lineTotalAmount === 'number') {
        copy.lineTotalCents = this.toMinor((it as any).lineTotalAmount, dto.currency);
      }
      if (typeof (it as any).discountAmount === 'number') {
        copy.discountCents = this.toMinor((it as any).discountAmount, dto.currency);
      }
      if (typeof (it as any).finalPriceAmount === 'number') {
        copy.finalPriceCents = this.toMinor((it as any).finalPriceAmount, dto.currency);
      }
      if (typeof (it as any).totalTaxAmount === 'number') {
        copy.totalTaxCents = this.toMinor((it as any).totalTaxAmount, dto.currency);
      }
      return copy;
    });
  }

  private async isPromotionApplicable(promo: PromotionDocument, item: OrderItemDto) {
    console.log('🔍 Checking promotion applicability:', {
      promotionId: promo._id,
      promotionTitle: promo.title,
      isActive: promo.isActive,
      itemProductId: item.productId,
      itemVendorId: item.vendorId,
      itemCategoryId: item.categoryId,
      itemSubcategoryId: item.subcategoryId,
    });

    if (!promo.isActive) {
      console.log('❌ Promotion not active');
      return false;
    }

    const now = new Date();
    if (promo.promotionStartAt && now < new Date(promo.promotionStartAt)) {
      console.log('❌ Promotion not started yet');
      return false;
    }
    if (promo.promotionEndAt && now > new Date(promo.promotionEndAt)) {
      console.log('❌ Promotion expired');
      return false;
    }

    // Check minimum order amount if specified
    if (
      promo.minOrderAmountCents &&
      item.unitPriceCents * item.quantity < promo.minOrderAmountCents
    ) {
      console.log('❌ Order amount below minimum:', {
        required: promo.minOrderAmountCents,
        actual: item.unitPriceCents * item.quantity,
      });
      return false;
    }

    // No targets => assume applies to vendor-wide
    const targets = (promo.targets || []) as any[];
    console.log(
      '🎯 Promotion targets:',
      targets.map((t) => ({
        type: t.targetType,
        id: t.targetId,
      }))
    );

    if (!targets.length) {
      const vendorMatch = String(item.vendorId) === String(promo.vendorId);
      console.log('🏪 Vendor-wide promotion:', {
        vendorMatch,
        promoVendor: promo.vendorId,
        itemVendor: item.vendorId,
      });
      return vendorMatch;
    }

    for (const t of targets) {
      if (t.targetType === PromotionTargetType.PRODUCT && t.targetId && item.productId) {
        const match = String(t.targetId) === String(item.productId);
        console.log('📦 Product target check:', {
          targetId: t.targetId,
          itemProductId: item.productId,
          match,
        });
        if (match) return true;
      }
      if (t.targetType === PromotionTargetType.CATEGORY) {
        const match = String(t.targetId) === String(item.categoryId);
        console.log('📂 Category target check:', {
          targetId: t.targetId,
          itemCategoryId: item.categoryId,
          match,
        });
        if (match) return true;
      }
      if (t.targetType === PromotionTargetType.SUBCATEGORY && item.subcategoryId) {
        const match = String(t.targetId) === String(item.subcategoryId);
        console.log('📁 Subcategory target check:', {
          targetId: t.targetId,
          itemSubcategoryId: item.subcategoryId,
          match,
        });
        if (match) return true;
      }
      if (t.targetType === PromotionTargetType.VENDOR) {
        const match = String(t.targetId) === String(item.vendorId);
        console.log('🏪 Vendor target check:', {
          targetId: t.targetId,
          itemVendorId: item.vendorId,
          match,
        });
        if (match) return true;
      }
    }

    console.log('❌ No promotion targets matched');
    return false;
  }

  private async enrichItemsWithDiscounts(dto: CreateOrderDto) {
    for (const it of dto.items) {
      // Initialize discount values
      it.promotionDiscountedPrice = 0;
      it.couponDiscountedPrice = 0;

      // Validate and apply promotion discount
      if (it.appliedPromotionId) {
        try {
          const promo = await this.promotionModel.findById(it.appliedPromotionId);
          console.log(`Checking promotion ${it.appliedPromotionId}:`, {
            found: !!promo,
            isActive: promo?.isActive,
            discountType: promo?.discountType,
            discountValue: promo?.discountValue,
            vendorId: promo?.vendorId,
            itemVendorId: it.vendorId,
          });

          if (promo && (await this.isPromotionApplicable(promo, it))) {
            if (promo.discountType === DiscountType.PERCENTAGE) {
              const lineTotal = it.unitPriceCents * it.quantity;
              const discount = Math.round((lineTotal * promo.discountValue) / 100);
              it.promotionDiscountedPrice = Math.max(0, Math.min(discount, lineTotal));
              console.log(
                `Applied promotion discount: ${discount} cents on line total ${lineTotal}`
              );
            }
          } else {
            console.log(`Promotion ${it.appliedPromotionId} not applicable:`, {
              promoExists: !!promo,
              isApplicable: promo ? await this.isPromotionApplicable(promo, it) : false,
            });
            // Remove invalid promotion
            it.appliedPromotionId = undefined;
            it.promotionDiscountedPrice = 0;
          }
        } catch (error) {
          console.error('Error applying promotion:', error);
          it.appliedPromotionId = undefined;
          it.promotionDiscountedPrice = 0;
        }
      }

      // Validate and apply per-item coupon discount
      if ((it as any).couponCode) {
        try {
          const apply: ApplyCouponDto = {
            userId: dto.userId,
            couponCode: (it as any).couponCode,
            cartItems: [
              {
                productId: it.productId!,
                vendorId: it.vendorId,
                quantity: it.quantity,
                unitPrice: it.unitPriceCents / this.getMinorUnit(dto.currency),
                totalPrice: (it.unitPriceCents * it.quantity) / this.getMinorUnit(dto.currency),
              },
            ],
            cartSubtotal: (it.unitPriceCents * it.quantity) / this.getMinorUnit(dto.currency),
            shippingCost: 0,
          } as any;

          const result = await this.couponsService.applyCoupon(apply);
          if (result.valid) {
            const discountAmount = this.toMinor(result.discountAmount || 0, dto.currency);
            const lineTotal = it.unitPriceCents * it.quantity;
            it.couponDiscountedPrice = Math.max(0, Math.min(discountAmount, lineTotal));
          } else {
            // Remove invalid coupon
            (it as any).couponCode = undefined;
            it.couponDiscountedPrice = 0;
          }
        } catch (error) {
          console.error('Error applying per-item coupon:', error);
          (it as any).couponCode = undefined;
          it.couponDiscountedPrice = 0;
        }
      }
    }
  }

  private async applyLoyaltyDiscount(dto: CreateOrderDto, currentTotalPayableCents: number) {
    console.log('Applying loyalty discount:', {
      appliedLoyaltyPoints: dto.appliedLoyaltyPoints,
      availableLoyaltyPoints: dto.availableLoyaltyPoints,
      pointsDiscountAmount: dto.pointsDiscountAmount,
      currentTotalPayableCents,
    });

    // Check if loyalty discount values are provided in the DTO
    if (dto.appliedLoyaltyPoints && dto.availableLoyaltyPoints && dto.pointsDiscountAmount) {
      // Validate user has enough points
      const userPoints = await this.userPointsModel.findOne({ userId: dto.userId });
      console.log('User points from database:', userPoints);

      if (!userPoints) {
        console.log('Creating new user points record');
        const newUserPoints = await this.userPointsModel.create({
          userId: dto.userId,
          totalPoints: 0,
          totalEarned: 0,
          totalRedeemed: 0,
          totalPurchased: 0,
        });
        console.log('Created user points:', newUserPoints);
        throw new BadRequestException('User has no loyalty points available');
      }

      if (dto.appliedLoyaltyPoints > userPoints.totalPoints) {
        throw new BadRequestException(
          `Insufficient loyalty points. Available: ${userPoints.totalPoints}, Requested: ${dto.appliedLoyaltyPoints}`
        );
      }

      // Use provided values from DTO (from loyalty-discount endpoint)
      const mu = this.getMinorUnit(dto.currency);
      let discountAmountFromDto = dto.pointsDiscountAmount;
      let discountCents: number;

      const rateDoc = await this.pointsConversionRateModel
        .findOne({ is_active: true })
        .select('earn_rate')
        .lean()
        .exec();

      if (rateDoc && typeof rateDoc.earn_rate === 'number' && rateDoc.earn_rate > 0) {
        discountAmountFromDto = dto.appliedLoyaltyPoints / rateDoc.earn_rate;
        discountCents = discountAmountFromDto * mu;
      } else {
        discountCents = dto.pointsDiscountAmount * mu;
      }

      const applied = Math.min(discountCents, currentTotalPayableCents);

      console.log('Loyalty discount calculation:', {
        pointsDiscountAmount: dto.pointsDiscountAmount,
        discountCents,
        applied,
        minorUnit: mu,
      });

      // Update user points in database
      if (dto.appliedLoyaltyPoints > 0) {
        // Update user points record
        await this.userPointsModel.updateOne(
          { userId: dto.userId },
          {
            $inc: {
              totalPoints: -dto.appliedLoyaltyPoints,
              totalRedeemed: dto.appliedLoyaltyPoints,
            },
          }
        );

        // Add to transaction history
        await this.userPointsHistoryModel.create({
          userId: dto.userId,
          type: 'redeemed',
          points: dto.appliedLoyaltyPoints,
          description: `Redeemed ${dto.appliedLoyaltyPoints} points for order discount (${dto.pointsDiscountAmount} KWD)`,
        });

        console.log(
          `Successfully applied loyalty discount: ${applied} cents from ${dto.appliedLoyaltyPoints} points`
        );
      }

      return {
        loyaltyDiscountCents: applied,
        usedPoints: dto.appliedLoyaltyPoints,
      };
    }

    // Fallback to original calculation logic if values not provided
    const totalPoints = (dto.items || []).reduce(
      (acc, i) => acc + (i.appliedLoyaltyPoints || 0),
      0
    );

    if (!totalPoints) return { loyaltyDiscountCents: 0, usedPoints: 0 };

    // Get user's current loyalty points
    let userPoints = await this.userPointsModel.findOne({ userId: dto.userId });

    if (!userPoints) {
      // Create default user points if not exists
      userPoints = await this.userPointsModel.create({
        userId: dto.userId,
        totalPoints: 0,
        totalEarned: 0,
        totalRedeemed: 0,
        totalPurchased: 0,
      });
    }

    const availablePoints = userPoints.totalPoints;

    // Check if user has enough points
    if (totalPoints > availablePoints) {
      throw new BadRequestException(
        `Insufficient loyalty points. Available: ${availablePoints}, Requested: ${totalPoints}`
      );
    }

    // Calculate discount based on conversion rate
    // If a record exists in points_conversion_rate with earn_rate > 0,
    // interpret it as: earn_rate points = 1 KWD. Otherwise, fallback to 100 points = 1 KWD.
    let discountAmount = 0;
    let pointsUsed = 0;
    console.log('totalPoints ------------------>', totalPoints);
    if (totalPoints >= 1) {
      console.log('totalPoints >= 1 ------------------>');
      // Default conversion: 100 points = 1 KWD
      let earnRate = 100;
      try {
        const rateDoc = await this.pointsConversionRateModel
          .findOne({ is_active: true })
          .select('earn_rate')
          .lean()
          .exec();
        console.log('rateDoc ------------------>', rateDoc);
        if (rateDoc && typeof rateDoc.earn_rate === 'number' && rateDoc.earn_rate > 0) {
          earnRate = rateDoc.earn_rate;
        }
      } catch (e) {
        // On any error, keep fallback earnRate = 100
        console.error('Error getting points conversion rate:', e);
      }

      // points / earnRate = KWD discount (e.g., earn_rate=70, points=140 => 2 KWD)
      discountAmount = totalPoints / earnRate;
      pointsUsed = totalPoints;
    } else {
      // Not enough points for any discount
      discountAmount = 0;
      pointsUsed = 0;
    }

    // Convert discount to cents
    const mu = this.getMinorUnit(dto.currency);
    const discountCents = discountAmount * mu;
    const applied = Math.min(discountCents, currentTotalPayableCents);

    // Update user points in database
    if (pointsUsed > 0) {
      // Update user points record
      await this.userPointsModel.updateOne(
        { userId: dto.userId },
        {
          $inc: {
            totalPoints: -pointsUsed,
            totalRedeemed: pointsUsed,
          },
        }
      );

      // Add to transaction history
      await this.userPointsHistoryModel.create({
        userId: dto.userId,
        type: 'redeemed',
        points: pointsUsed,
        description: `Redeemed ${pointsUsed} points for order discount (${discountAmount} KWD)`,
      });
    }

    return {
      loyaltyDiscountCents: applied,
      usedPoints: pointsUsed,
    };
  }

  private async computeFees(totalPayableCents: number, paymentMethodType: PaymentMethod | string) {
    const payoutPolicies = await this.payoutPoliciesService.getAllPolicies();
    const payoutPolicy =
      Array.isArray(payoutPolicies) && payoutPolicies.length > 0 ? payoutPolicies[0] : null;
    const platformRate = payoutPolicy?.default_commission_rate
      ? payoutPolicy?.default_commission_rate
      : Number(process.env.PLATFORM_FEE_PERCENT ?? 2);

    const platformCents = Math.round((totalPayableCents * Math.max(0, platformRate)) / 100);

    const fees = [
      {
        code: FeeType.PLATFORM_COMMISSION,
        label: 'Platform fee',
        amountCents: platformCents,
        percentage: platformRate,
        recipient: 'platform',
        scope: 'order',
        metadata: {},
      },
    ];

    // Add payment processing fee only for non-COD payments
    const isCOD =
      paymentMethodType === PaymentMethod.CASH_ON_DELIVERY || paymentMethodType === 'cod';

    if (!isCOD) {
      const payoutPolicies = await this.payoutPoliciesService.getAllPolicies();
      const payoutPolicy =
        Array.isArray(payoutPolicies) && payoutPolicies.length > 0 ? payoutPolicies[0] : null;
      const gatewayRate = payoutPolicy?.processing_fee
        ? payoutPolicy?.processing_fee
        : Number(process.env.PAYMENT_GATEWAY_FEE_PERCENT ?? 0.25);
      const gatewayCents = Math.round((totalPayableCents * Math.max(0, gatewayRate)) / 100);

      fees.push({
        code: FeeType.PAYMENT_PROCESSING,
        label: 'Payment gateway charges',
        amountCents: gatewayCents,
        percentage: gatewayRate,
        recipient: 'processor',
        scope: 'payment',
        metadata: {},
      });
    } else {
      // For COD, still include the fee structure but with 0 amount
      fees.push({
        code: FeeType.PAYMENT_PROCESSING,
        label: 'Payment gateway charges',
        amountCents: 0,
        percentage: 0,
        recipient: 'processor',
        scope: 'payment',
        metadata: {},
      });
    }

    return { fees };
  }

  private computeLineTotals(item: OrderItemDto) {
    const qty = Math.max(1, item.quantity);
    const unit = Math.max(0, item.unitPriceCents);
    const lineTotalCents = unit * qty;

    // Calculate total discounts (promotion + coupon + manual discount)
    const promotionDiscount = Math.max(0, item.promotionDiscountedPrice ?? 0);
    const couponDiscount = Math.max(0, item.couponDiscountedPrice ?? 0);
    const manualDiscount = Math.max(0, item.discountCents ?? 0);

    // Total discount cannot exceed line total
    const totalDiscount = Math.min(
      lineTotalCents,
      promotionDiscount + couponDiscount + manualDiscount
    );

    const finalPriceCents = Math.max(0, lineTotalCents - totalDiscount);

    return {
      lineTotalCents,
      discountCents: totalDiscount,
      finalPriceCents,
      promotionDiscount,
      couponDiscount,
      manualDiscount,
    };
  }

  private autoComputeTotals(items: OrderItemDto[], shippingCents = 0, handlingCents = 0) {
    let subtotalCents = 0;
    let totalDiscountCents = 0;
    let itemsFinalCents = 0;

    const taxRate = this.getTaxRatePercent();
    let totalTaxCents = 0;

    for (const it of items) {
      const t = this.computeLineTotals(it);
      subtotalCents += t.lineTotalCents;
      totalDiscountCents += t.discountCents;
      itemsFinalCents += t.finalPriceCents;

      const taxForItem = Math.round((t.finalPriceCents * taxRate) / 100);
      totalTaxCents += taxForItem;
    }

    const totalPayableCents = Math.max(
      0,
      itemsFinalCents + totalTaxCents + (shippingCents || 0) + (handlingCents || 0)
    );
    return {
      subtotalCents,
      totalDiscountCents,
      totalTaxCents,
      shippingCents: shippingCents || 0,
      handlingCents: handlingCents || 0,
      totalPayableCents,
    };
  }

  private async validateAndReserveStock(items: OrderItemDto[]) {
    // Reserve stock by atomically decrementing available stock.
    // If any reservation fails, roll back previously decremented items.
    const decremented: { productId: string; qty: number }[] = [];
    try {
      for (const item of items) {
        if (!item.productId) {
          throw new BadRequestException('productId is required for stock validation');
        }
        if (item.productId) {
          const product = await this.productModel.findById(toObjectId(item.productId));
          if (!product || !product.isEnabledtotalStock) {
            continue; // Skip stock validation for this item if stock tracking is disabled
          }
        }
        const qty = Math.max(1, item.quantity);
        const res = await this.productModel.updateOne(
          { _id: toObjectId(item.productId), totalStock: { $gte: qty } },
          { $inc: { totalStock: -qty } }
        );
        if (res.modifiedCount !== 1) {
          throw new BadRequestException(`Insufficient stock for product ${item.productId}`);
        }
        decremented.push({ productId: item.productId, qty });

        // If stock becomes 0, mark outOfStock (best-effort; we read latest doc)
        const prod = await this.productModel.findById(item.productId).lean();
        const product = prod as any;
        if (product && product.totalStock <= 0 && !product.outOfStock) {
          await this.productModel.updateOne({ _id: product._id }, { $set: { outOfStock: true } });
        }
      }
      return () => this.rollbackStock(decremented);
    } catch (e) {
      await this.rollbackStock(decremented);
      throw e;
    }
  }

  private async rollbackStock(entries: { productId: string; qty: number }[]) {
    for (const e of entries) {
      try {
        await this.productModel.updateOne(
          { _id: toObjectId(e.productId) },
          { $inc: { totalStock: e.qty } }
        );
      } catch (_) { }
    }
  }

  private async applyCouponIfAny(dto: CreateOrderDto, computedSubtotal: number) {
    if (!dto.couponCode) return { discountCents: 0, valid: false, coupon: null };

    try {
      const mu = this.getMinorUnit(dto.currency);
      const cartItems: CartItemDto[] = dto.items
        .filter((i) => !!i.productId)
        .map((i) => {
          const netLineTotalCents = i.unitPriceCents * i.quantity - (i.promotionDiscountedPrice || 0);
          const netUnitCents = netLineTotalCents / Math.max(1, i.quantity);
          return {
            productId: i.productId!,
            vendorId: i.vendorId,
            quantity: i.quantity,
            unitPrice: netUnitCents / mu,
            totalPrice: netLineTotalCents / mu,
          };
        });

      // First, validate the coupon without tracking usage
      const coupon = await this.couponsService.findByCode(dto.couponCode);
      const validationResult = await this.validateCouponForOrder(
        coupon,
        dto.userId,
        computedSubtotal / mu,
        cartItems
      );

      if (!validationResult.valid) {
        throw new BadRequestException(validationResult.message || 'Invalid coupon');
      }

      const discountAmount = this.toMinor(validationResult.discountAmount || 0, dto.currency);
      return {
        discountCents: Math.max(0, Math.min(discountAmount, computedSubtotal)),
        valid: true,
        message: validationResult.message,
        coupon: coupon,
        discountAmount: validationResult.discountAmount || 0,
      };
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      console.error('Error applying order-level coupon:', error);
      throw new BadRequestException('Failed to apply coupon. Please check coupon validity.');
    }
  }

  /**
   * Validate coupon without tracking usage - only for validation purposes
   */
  private async validateCouponForOrder(
    coupon: any,
    userId: string,
    cartSubtotal: number,
    _artItems: CartItemDto[]
  ) {
    // Check if coupon is active
    if (!coupon.isActive) {
      return {
        valid: false,
        discountAmount: 0,
        message: 'Coupon is not active',
      };
    }

    // Check date range
    const now = new Date();
    if (now < coupon.validFrom || now > coupon.validTo) {
      return {
        valid: false,
        discountAmount: 0,
        message: 'Coupon is not valid for current date',
      };
    }

    // Check minimum order value
    if (cartSubtotal < coupon.minOrderValue) {
      return {
        valid: false,
        discountAmount: 0,
        message: `Minimum order value of ${coupon.minOrderValue} required`,
      };
    }

    // Check global usage limit
    if (coupon.maxUsage && coupon.usageCount >= coupon.maxUsage) {
      return {
        valid: false,
        discountAmount: 0,
        message: 'Coupon usage limit exceeded',
      };
    }

    // Check per-user limit WITHOUT incrementing usage
    if (coupon.perUserLimit) {
      const userUsage = await this.couponUsageModel.findOne({
        couponId: (coupon as any)._id,
        userId: toObjectId(userId),
      });
      const currentUsage = userUsage ? userUsage.usageCount : 0;

      if (currentUsage >= coupon.perUserLimit) {
        return {
          valid: false,
          discountAmount: 0,
          message: 'Personal usage limit exceeded for this coupon',
        };
      }
    }

    // Check user-specific restrictions
    if (coupon.applicableUsers.length > 0) {
      const isUserEligible = coupon.applicableUsers.some((id: any) => id.toString() === userId);
      if (!isUserEligible) {
        return {
          valid: false,
          discountAmount: 0,
          message: 'You are not eligible for this coupon',
        };
      }
    }

    // Calculate discount based on coupon type (handle both formats)
    let discountAmount = 0;
    const couponType = coupon.type?.toUpperCase() || coupon.type;

    if (couponType === 'PERCENTAGE_DISCOUNT' || couponType === 'percentage_discount') {
      discountAmount = (cartSubtotal * coupon.discount) / 100;
    } else if (couponType === 'FIXED_AMOUNT_DISCOUNT' || couponType === 'fixed_amount_discount') {
      discountAmount = Math.min(coupon.discount, cartSubtotal);
    }

    return {
      valid: true,
      discountAmount: Math.round(discountAmount * 100) / 100,
      message: `Coupon applied successfully`,
    };
  }

  async create(dto: CreateOrderDto) {
    // Normalize incoming amounts (support either cents or amounts) and force base currency
    this.normalizeDtoAmounts(dto);

    // Basic sanity checks
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Order must contain at least one item');
    }

    // Validate the entire discount chain before processing
    await this.validateDiscountChain(dto);

    // 1) Server-side price authority: override unit prices from live product catalog when productId provided
    const productIds = Array.from(
      new Set(dto.items.map((i) => i.productId).filter(Boolean))
    ) as string[];
    const productsMap = new Map<string, ProductDocument>();
    if (productIds.length) {
      const prods = await this.productModel
        .find({ _id: { $in: productIds.map((id) => toObjectId(id, 'productId')) } })
        .lean();
      for (const p of prods as any[]) {
        productsMap.set(String(p._id), p as any);
      }
      for (const it of dto.items) {
        if (it.productId && productsMap.has(String(it.productId))) {
          const product = productsMap.get(String(it.productId));
          if (product) {
            // productPrice is in KWD; convert to minor units
            if (typeof product.productPrice === 'number') {
              it.unitPriceCents = this.toMinor(product.productPrice, dto.currency);
            }
            // Fill snapshots if missing
            it.title = it.title ?? product.title;
            it.description = it.description ?? product.description;
            it.sku = it.sku ?? product.slug;
            it.categoryId = it.categoryId ?? String(product.categoryId);
            it.subcategoryId = it.subcategoryId ?? String(product.subCategoryId || '');
            it.imageUrls =
              Array.isArray(it.imageUrls) && it.imageUrls.length
                ? it.imageUrls
                : [product.imageUrl, ...(product.productImagesUrls || [])].filter(Boolean);
          }
        }
      }
    }

    // 2) Validate and enrich per-item promos and coupons
    await this.enrichItemsWithDiscounts(dto);

    // 3) Optional charges via env toggles
    const shippingEnabled = this.isEnabled('ENABLE_SHIPPING_COST', false);
    const handlingEnabled = this.isEnabled('ENABLE_HANDLING_COST', false);
    const shippingCents = shippingEnabled ? Math.max(0, dto.totals?.shippingCents || 0) : 0;
    const handlingCents = handlingEnabled ? Math.max(0, dto.totals?.handlingCents || 0) : 0;

    // 4) Auto-compute totals from items with tax + optional charges
    const baselineTotals = this.autoComputeTotals(dto.items, shippingCents, handlingCents);

    // 5) Apply coupon at order level if provided
    // Calculate net subtotal (subtotal - item discounts) for sequential coupon application
    const netSubtotalCents = Math.max(0, baselineTotals.subtotalCents - baselineTotals.totalDiscountCents);
    const couponResult = await this.applyCouponIfAny(dto, netSubtotalCents);
    const totalsAfterCoupon = {
      ...baselineTotals,
      totalDiscountCents: Math.max(
        0,
        baselineTotals.totalDiscountCents + (couponResult.discountCents || 0)
      ),
    };
    totalsAfterCoupon.totalPayableCents = Math.max(
      0,
      baselineTotals.subtotalCents -
      totalsAfterCoupon.totalDiscountCents +
      totalsAfterCoupon.totalTaxCents +
      shippingCents +
      handlingCents
    );

    // 6) Loyalty points discount applied order-wide
    const loyalty = await this.applyLoyaltyDiscount(dto, totalsAfterCoupon.totalPayableCents);
    totalsAfterCoupon.totalPayableCents = Math.max(
      0,
      totalsAfterCoupon.totalPayableCents - (loyalty.loyaltyDiscountCents || 0)
    );

    // 6.5) Distribute order-level discounts to items for proper attribution
    this.distributeOrderDiscountsToItems(
      dto.items,
      couponResult.discountCents || 0,
      loyalty.loyaltyDiscountCents || 0,
      baselineTotals.subtotalCents
    );

    // 7) Compute platform and gateway fees based on final payable
    console.log('DTO Payment Method --------- ', dto.paymentMethod);
    const { fees } = await this.computeFees(
      totalsAfterCoupon.totalPayableCents,
      dto.paymentMethod || PaymentMethod.CASH_ON_DELIVERY
    );

    // Validate/reserve stock
    const undoReservation = await this.validateAndReserveStock(dto.items);

    // Build payment snapshot
    const method = dto.paymentMethod || PaymentMethod.CASH_ON_DELIVERY;
    const paymentStatus =
      method === PaymentMethod.CASH_ON_DELIVERY ? PaymentStatus.PAID : PaymentStatus.PAID;
    if (method !== PaymentMethod.CASH_ON_DELIVERY && !dto.transactionId) {
      await undoReservation();
      throw new BadRequestException('transactionId is required for non-COD payments');
    }

    const order: Partial<Order> = {
      orderNumber: genOrderNumber(),
      userId: toObjectId(dto.userId),
      vendorId: toObjectId(dto.vendorId),
      transactionId: dto.transactionId || null,
      items: dto.items.map((i) => ({
        vendorId: toObjectId(i.vendorId),
        userId: toObjectId(i.userId),
        productId: i.productId ? toObjectId(i.productId) : null,
        title: i.title || null,
        description: i.description || null,
        sku: i.sku || null,
        barcode: i.barcode || null,
        categoryId: toObjectId(i.categoryId),
        subcategoryId: i.subcategoryId ? toObjectId(i.subcategoryId) : null,
        variants: (i.variants || []).map((v) => ({
          name: v.name || null,
          value: v.value || null,
          displayValue: v.displayValue || null,
        })),
        unitPriceCents: i.unitPriceCents,
        quantity: i.quantity,
        lineTotalCents: this.computeLineTotals(i).lineTotalCents,
        discountCents: this.computeLineTotals(i).discountCents,
        finalPriceCents: this.computeLineTotals(i).finalPriceCents,
        taxes: [],
        totalTaxCents: 0,
        appliedPromotionId: i.appliedPromotionId ? toObjectId(i.appliedPromotionId) : null,
        promotionDiscountedPrice: i.promotionDiscountedPrice || 0,
        appliedCouponId: i.appliedCouponId ? toObjectId(i.appliedCouponId) : null,
        couponDiscountedPrice: i.couponDiscountedPrice || 0,
        couponCode: i.couponCode || dto.couponCode || null,
        isLoyaltyPointsAvailable: i.isLoyaltyPointsAvailable || false,
        appliedLoyaltyPoints: loyalty.usedPoints || null,
        appliedGiftLoyaltyPointsAmount: i.appliedGiftLoyaltyPointsAmount || null,
        fulfillmentStatus: 'pending' as any,
        reservationExpiresAt: null,
        isReturnable: i.isReturnable ?? true,
        returnWindowExpiresAt: i.returnWindowExpiresAt || null,
        weightGrams: i.weightGrams || 0,
        dimensions: i.dimensions || null,
        imageUrls: i.imageUrls || [],
        metadata: i.metadata || {},
      })),
      currency: dto.currency || 'KWD',
      totals: {
        subtotalCents: totalsAfterCoupon.subtotalCents,
        totalDiscountCents: totalsAfterCoupon.totalDiscountCents,
        totalTaxCents: totalsAfterCoupon.totalTaxCents,
        shippingCents: totalsAfterCoupon.shippingCents,
        handlingCents: totalsAfterCoupon.handlingCents,
        totalPayableCents: totalsAfterCoupon.totalPayableCents,
        exchangeRate: dto.totals?.exchangeRate ?? 1,
        baseCurrency: dto.totals?.baseCurrency || null,
      },
      billingAddressId: dto.billingAddressId ? toObjectId(dto.billingAddressId) : null,
      billingAddress: dto.billingAddress
        ? {
          fullName: dto.billingAddress.fullName,
          addressLine1: dto.billingAddress.addressLine1,
          addressLine2: dto.billingAddress.addressLine2 || null,
          city: dto.billingAddress.city,
          state: dto.billingAddress.state,
          postalCode: dto.billingAddress.postalCode,
          country: dto.billingAddress.country,
          taxId: dto.billingAddress.taxId || null,
        }
        : null,
      userAddressId: dto.userAddressId ? toObjectId(dto.userAddressId) : null,
      payments: [
        {
          method,
          status: paymentStatus,
          disputeStatus: 'none' as any,
          amountCents: totalsAfterCoupon.totalPayableCents,
          transactionId: dto.transactionId || null,
          providerResponse: {},
        },
      ],
      subscription: null,
      fees: fees as any,
      settlements: [],
      loyalty: {
        earnedPoints: 0, // Will be calculated when order is delivered
        usedPoints: loyalty.usedPoints,
        pointsValueCents: (loyalty.loyaltyDiscountCents || 0) / this.getMinorUnit(dto.currency),
      },
      orderStatus: OrderStatus.CREATED,
      confirmedAt: null,
      paidAt: null,
      totalAmount: null,
      vendorCommission: null,
      platformFee: null,
      paymentGatewayCharges: null,
      netAmount: null,
      shippedAt: null,
      shipmentStatus: ShipmentStatus.CREATED,
      deliveredAt: null,
      fulfilledAt: null,
      cancelledAt: null,
      refunds: [],
      totalRefundedCents: 0,
      customerNotes: dto.customerNotes || null,
      internalNotes: null,
      riskScore: 0,
      isFraudulent: false,
      requiresManualReview: false,
      source: 'api',
      referrer: null,
      lifecycle: {},
      metadata: dto.metadata || {},
    } as any;

    try {
      const created = await this.orderModel.create(order);

      // Track coupon usage ONLY after successful order creation
      if (couponResult.valid && couponResult.coupon && couponResult.discountAmount > 0) {
        try {
          await this.trackCouponUsageAfterOrder(
            couponResult.coupon,
            dto.userId,
            couponResult.discountAmount
          );
        } catch (error) {
          console.error('Error tracking coupon usage after order creation:', error);
          // Don't fail the order if coupon tracking fails
        }
      }

      // Log successful order creation with discount details
      console.log(`Order created successfully: ${(created as any).orderNumber}`, {
        orderId: (created as any)._id,
        userId: dto.userId,
        originalSubtotal: baselineTotals.subtotalCents,
        totalPayableCents: totalsAfterCoupon.totalPayableCents,
        totalDiscountCents: totalsAfterCoupon.totalDiscountCents,
        couponDiscountCents: couponResult.discountCents || 0,
        loyaltyPointsUsed: loyalty.usedPoints,
        loyaltyDiscountCents: loyalty.loyaltyDiscountCents,
        couponCode: dto.couponCode || null,
        promotionsApplied: dto.items.filter((i) => i.appliedPromotionId).length,
        itemDiscounts: dto.items.map((i) => ({
          productId: i.productId,
          promotionDiscount: i.promotionDiscountedPrice || 0,
          couponDiscount: i.couponDiscountedPrice || 0,
          loyaltyDiscount: i.appliedGiftLoyaltyPointsAmount || 0,
        })),
      });

      // Create system notifications for order creation
      try {
        // Notification for admin about new order
        await this.createAdminNotifications({
          notificationType: NotificationType.NEW_ORDER_CREATED,
          title: 'New Order Created',
          message: `New order #${(created as any).orderNumber} has been created`,
          relatedOrderId: (created as any)._id.toString(),
          relatedUserId: dto.userId,
          metadata: {
            orderNumber: (created as any).orderNumber,
            orderValue: totalsAfterCoupon.totalPayableCents,
            currency: dto.currency || 'KWD',
            itemCount: dto.items.length,
            paymentMethod: method,
          },
          priority: NotificationPriority.HIGH,
        });

        // Notification for vendor about new order
        if (dto.vendorId) {
          const vendor = await this.vendorModel
            .findById(dto.vendorId)
            .select('userId title')
            .exec();
          if (vendor) {
            await this.createVendorOrderNotification(created, vendor);
          }
        }
      } catch (error) {
        this.logger.warn('Failed to create order notifications:', error);
        // Don't fail the order creation if notifications fail
      }

      // Populate full product info for response
      const populated = await this.orderModel
        .findById((created as any)._id)
        .populate('items.productId')
        .lean();
      const mu = this.getMinorUnit((populated as any)?.currency || 'KWD');

      // Append human-readable amount fields and attach product info
      const response: any = { ...populated };
      if (response?.items) {
        response.items = response.items.map((it: unknown) => ({
          ...(it as any),
          unitPriceAmount: ((it as any).unitPriceCents || 0) / mu,
          lineTotalAmount: ((it as any).lineTotalCents || 0) / mu,
          discountAmount: ((it as any).discountCents || 0) / mu,
          finalPriceAmount: ((it as any).finalPriceCents || 0) / mu,
          totalTaxAmount: ((it as any).totalTaxCents || 0) / mu,
          promotionDiscountAmount: ((it as any).promotionDiscountedPrice || 0) / mu,
          couponDiscountAmount: ((it as any).couponDiscountedPrice || 0) / mu,
          product: (it as any).productId || null,
        }));
      }
      if (response?.totals) {
        response.totals = {
          ...response.totals,
          subtotalAmount: (response.totals.subtotalCents || 0) / mu,
          totalDiscountAmount: (response.totals.totalDiscountCents || 0) / mu,
          totalTaxAmount: (response.totals.totalTaxCents || 0) / mu,
          shippingAmount: (response.totals.shippingCents || 0) / mu,
          handlingAmount: (response.totals.handlingCents || 0) / mu,
          totalPayableAmount: (response.totals.totalPayableCents || 0) / mu,
        };
      }

      // Add loyalty discount information
      if (response?.loyalty) {
        response.loyalty = {
          ...response.loyalty,
          pointsDiscountAmount: (loyalty.loyaltyDiscountCents || 0) / mu,
        };
      }

      // Also include convenience fee amounts
      response.platformCommissionAmount = (response.platformCommissionCents || 0) / mu;
      response.paymentProcessingFeeAmount = (response.paymentProcessingFeeCents || 0) / mu;
      response.vendorCommissionAmount = (response.vendorCommissionCents || 0) / mu;
      response.serviceFeeAmount = (response.serviceFeeCents || 0) / mu;
      response.marketingFeeAmount = (response.marketingFeeCents || 0) / mu;

      return response;
    } catch (e) {
      await undoReservation();
      const error = e as Error;
      console.error('Order creation failed:', {
        userId: dto.userId,
        error: error.message,
        couponCode: dto.couponCode,
        loyaltyPoints: dto.appliedLoyaltyPoints,
      });
      throw e;
    }
  }

  // users.service.ts (or orders.service.ts)
  async findMy(userId: string) {
    return (
      this.orderModel
        .find({ userId: toObjectId(userId) })
        // top-level vendor (if exists on order)
        .populate<{ vendorId: Vendor }>('vendorId', '-password -__v')
        // populate the nested productId inside each item
        .populate<{ items: Array<{ productId: Product | null }> }>(
          'items.productId',
          '-password -__v' // select fields to exclude from populated product
        )
        .sort({ createdAt: -1 })
        .lean()
        .exec()
    );
  }

  async findVendorByUserId(userId: string) {
    return this.vendorModel.findOne({ userId: toObjectId(userId) });
  }

  async findVendorOrders(vendorId: string, query: { page?: number; perPage?: number } = {}) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const perPage = query.perPage && query.perPage > 0 ? query.perPage : 10;
    const skip = (page - 1) * perPage;

    const [records, totalRecords] = await Promise.all([
      this.orderModel
        .find({ vendorId: toObjectId(vendorId) })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(perPage)
        .lean(),
      this.orderModel.countDocuments({ vendorId: toObjectId(vendorId) }),
    ]);

    return {
      records,
      pagination: {
        totalRecords,
        page,
        perPage,
        totalPages: Math.ceil(totalRecords / perPage) || 1,
      },
    };
  }

  async findAllAdmin() {
    return this.orderModel.find().sort({ createdAt: -1 }).lean();
  }

  async findAllAdminPaginated(query: { page?: number; perPage?: number }) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const perPage = query.perPage && query.perPage > 0 ? query.perPage : 10;
    const skip = (page - 1) * perPage;

    const [records, totalRecords] = await Promise.all([
      this.orderModel.find().sort({ createdAt: -1 }).skip(skip).limit(perPage).lean(),
      this.orderModel.countDocuments(),
    ]);

    return {
      records,
      pagination: {
        totalRecords,
        page,
        perPage,
        totalPages: Math.ceil(totalRecords / perPage) || 1,
      },
    };
  }

  async findByIdForRequester(
    id: string,
    requester: { userId?: string; vendorId?: string; isAdmin?: boolean }
  ) {
    const order = await this.orderModel.findById(String(id).trim());
    if (!order) throw new NotFoundException('Order not found');

    const u = requester.userId ? String(order.userId) === String(requester.userId) : false;
    const v = requester.vendorId ? String(order.vendorId) === String(requester.vendorId) : false;
    if (!(u || v || requester.isAdmin)) {
      throw new ForbiddenException('Not allowed');
    }

    // Fetch vendor information
    const vendor = await this.vendorModel
      .findById(order.vendorId)
      .select('title arabicTitle avatarUrl')
      .lean();

    const orderJson = order.toJSON();

    // Create response object with vendor information
    const response = {
      ...orderJson,
      vendorId: {
        _id: order.vendorId,
        title: vendor?.title || null,
        arabicTitle: vendor?.arabicTitle || null,
        avatarUrl: vendor?.avatarUrl || null,
      },
    };

    return response;
  }

  async updateStatus(id: string, status: OrderStatus) {
    const order = await this.orderModel.findByIdAndUpdate(
      String(id).trim(),
      {
        $set: {
          orderStatus: status,
          confirmedAt: status === OrderStatus.CONFIRMED ? new Date() : undefined,
          deliveredAt: status === OrderStatus.DELIVERED ? new Date() : undefined,
        },
      },
      { new: true }
    );
    if (!order) throw new NotFoundException('Order not found');

    // Send push notification for order status update
    try {
      await this.sendOrderStatusNotification(String(order.userId), status, String(order._id));
    } catch (error) {
      this.logger.error('Error sending order status notification:', error);
    }

    // Award points when order is delivered
    if (status === OrderStatus.DELIVERED) {
      try {
        // Get product IDs from order items
        const productIds = order.items
          .map((item) => item.productId)
          .filter((id) => id !== null && id !== undefined);

        if (productIds.length > 0) {
          // Fetch products from database
          const products = await this.productModel
            .find({ _id: { $in: productIds } })
            .lean()
            .exec();

          // Calculate total points from orderPurchaseRedeemGiftPoint
          const totalPoints = products.reduce((sum, product) => {
            return sum + (product.orderPurchaseRedeemGiftPoint || product.earnedRedeemPoints || 0);
          }, 0);
          console.log('Order Points', totalPoints);

          // Award points to user if there are points to give
          if (totalPoints > 0) {
            await this.userPointsService.addPointsForOrderDelivery(
              String(order.userId),
              totalPoints,
              String(order._id)
            );
          }
        }
      } catch (error) {
        // Log error but don't fail the order status update
        console.error('Error awarding points for order delivery:', error);
      }
    }

    // Create system notifications for order status update
    try {
      // Notification for admin about order status change
      await this.createAdminNotifications({
        notificationType: NotificationType.ORDER_STATUS_UPDATED,
        title: 'Order Status Updated',
        message: `Order #${order.orderNumber} status changed to ${status}`,
        relatedOrderId: order._id.toString(),
        relatedUserId: order.userId.toString(),
        metadata: {
          orderNumber: order.orderNumber,
          newStatus: status,
          orderValue: order.totals?.totalPayableCents || 0,
          currency: order.currency || 'KWD',
        },
        priority: NotificationPriority.NORMAL,
      });

      // Notification for client about order status change
      await this.createClientOrderStatusNotification(order, status);
    } catch (error) {
      this.logger.warn('Failed to create order status update notifications:', error);
      // Don't fail the status update if notifications fail
    }

    return order.toJSON();
  }

  async updateShipmentStatus(id: string, status: ShipmentStatus) {
    const order = await this.orderModel.findByIdAndUpdate(
      String(id).trim(),
      { $set: { shipmentStatus: status, shippedAt: status ? new Date() : undefined } },
      { new: true }
    );
    if (!order) throw new NotFoundException('Order not found');

    // Send push notification for shipment status update
    try {
      await this.sendShipmentStatusNotification(String(order.userId), status, String(order._id));
    } catch (error) {
      this.logger.error('Error sending shipment status notification:', error);
    }

    return order.toJSON();
  }

  async cancel(
    id: string,
    requester: { userId?: string; vendorId?: string; isAdmin?: boolean },
    reason?: string
  ) {
    const order = await this.orderModel.findById(String(id).trim());
    if (!order) throw new NotFoundException('Order not found');

    const u = requester.userId ? String(order.userId) === String(requester.userId) : false;
    const v = requester.vendorId ? String(order.vendorId) === String(requester.vendorId) : false;
    if (!(u || v || requester.isAdmin)) throw new ForbiddenException('Not allowed');

    if (
      [OrderStatus.CANCELLED, OrderStatus.COMPLETED, OrderStatus.DELIVERED].includes(
        order.orderStatus as OrderStatus
      )
    ) {
      throw new BadRequestException('Order cannot be cancelled at this stage');
    }

    order.orderStatus = OrderStatus.CANCELLED;
    order.cancelledAt = new Date();
    order.lifecycle = { ...(order.lifecycle || {}), cancelReason: reason || null };
    await order.save();

    // Rollback stock for all items since order is cancelled and assumed not shipped
    for (const it of order.items) {
      if (it.productId) {
        await this.productModel.updateOne(
          { _id: it.productId },
          { $inc: { totalStock: it.quantity } }
        );
      }
    }

    return order.toJSON();
  }

  async adminUpdate(id: string, patch: Partial<Order>) {
    const order = await this.orderModel.findByIdAndUpdate(
      String(id).trim(),
      { $set: patch },
      { new: true }
    );
    if (!order) throw new NotFoundException('Order not found');
    return order.toJSON();
  }

  async adminRemove(id: string) {
    const res = await this.orderModel.findByIdAndDelete(String(id).trim());
    if (!res) throw new NotFoundException('Order not found');
    return { deleted: true };
  }

  /**
   * Calculate loyalty points discount (runtime calculation only)
   * Rules: Simple ratio - 100 points = 1 KWD discount
   * @param dto - LoyaltyDiscountDto containing userId, totalPayment, and appliedLoyaltyPoints
   * @returns Calculated discount information
   */
  async calculateLoyaltyDiscount(dto: LoyaltyDiscountDto) {
    const { userId, totalPayment, appliedLoyaltyPoints } = dto;

    // Validate input
    if (totalPayment <= 0) {
      throw new BadRequestException('Total payment must be greater than 0');
    }

    if (appliedLoyaltyPoints < 0) {
      throw new BadRequestException('Applied loyalty points cannot be negative');
    }

    // Get user's current loyalty points
    let userPoints = await this.userPointsModel.findOne({ userId });

    if (!userPoints) {
      // Create default user points if not exists
      userPoints = await this.userPointsModel.create({
        userId,
        totalPoints: 0,
        totalEarned: 0,
        totalRedeemed: 0,
        totalPurchased: 0,
      });
    }

    const availablePoints = userPoints.totalPoints;

    // Check if user has enough points
    if (appliedLoyaltyPoints > availablePoints) {
      throw new BadRequestException(
        `Insufficient loyalty points. Available: ${availablePoints}, Requested: ${appliedLoyaltyPoints}`
      );
    }

    // Calculate discount based on conversion rate from database
    // Default: 100 points = 1 KWD if no rate is configured
    let pointsDiscountAmount = 0;
    let pointsUsed = 0;

    if (appliedLoyaltyPoints >= 1) {
      // Get conversion rate from database
      let earnRate = 100; // Default: 100 points = 1 KWD
      try {
        const rateDoc = await this.pointsConversionRateModel
          .findOne({ is_active: true })
          .select('earn_rate')
          .lean()
          .exec();
        if (rateDoc && typeof rateDoc.earn_rate === 'number' && rateDoc.earn_rate > 0) {
          earnRate = rateDoc.earn_rate;
        }
      } catch (e) {
        // On any error, keep fallback earnRate = 100
        console.error('Error getting points conversion rate:', e);
      }

      // Calculate discount: points / earnRate = KWD discount
      // Example: earn_rate=70, points=140 => 2 KWD discount
      pointsDiscountAmount = appliedLoyaltyPoints / earnRate;
      pointsUsed = appliedLoyaltyPoints;
    } else {
      // Not enough points for any discount
      pointsDiscountAmount = 0;
      pointsUsed = 0;
    }

    // Ensure discount doesn't exceed total payment
    if (pointsDiscountAmount > totalPayment) {
      pointsDiscountAmount = totalPayment;
    }

    // Calculate final payable amount
    const finalPayableAmount = Math.max(0, totalPayment - pointsDiscountAmount);
    const remainingPoints = availablePoints - pointsUsed;

    // Distribute discount across cart items if provided
    let discountedItems: any[] | undefined;
    if (dto.cartItems && dto.cartItems.length > 0 && pointsDiscountAmount > 0) {
      // Calculate subtotal from cart items
      const cartSubtotal = dto.cartItems.reduce(
        (sum, item) => sum + item.totalPrice,
        0
      );

      if (cartSubtotal > 0) {
        discountedItems = dto.cartItems.map((item) => {
          // Calculate proportional discount for this item
          const itemRatio = item.totalPrice / cartSubtotal;
          const itemDiscountAmount = Math.min(
            pointsDiscountAmount * itemRatio,
            item.totalPrice
          );

          // Calculate updated prices
          const updatedTotalPrice = Math.max(0, item.totalPrice - itemDiscountAmount);
          const updatedUnitPrice = updatedTotalPrice / item.quantity;

          return {
            productId: item.productId,
            vendorId: item.vendorId,
            quantity: item.quantity,
            originalUnitPrice: item.unitPrice,
            originalTotalPrice: item.totalPrice,
            discountAmount: Math.round(itemDiscountAmount * 100) / 100, // Round to 2 decimal places
            updatedUnitPrice: Math.round(updatedUnitPrice * 100) / 100,
            updatedTotalPrice: Math.round(updatedTotalPrice * 100) / 100,
          };
        });
      } else {
        // If subtotal is 0, return items without discount
        discountedItems = dto.cartItems.map((item) => ({
          productId: item.productId,
          vendorId: item.vendorId,
          quantity: item.quantity,
          originalUnitPrice: item.unitPrice,
          originalTotalPrice: item.totalPrice,
          discountAmount: 0,
          updatedUnitPrice: item.unitPrice,
          updatedTotalPrice: item.totalPrice,
        }));
      }
    }

    // Return runtime calculation results (no database changes)
    return {
      userId,
      totalPayment,
      appliedLoyaltyPoints,
      availableLoyaltyPoints: availablePoints,
      pointsDiscountAmount: pointsDiscountAmount,
      finalPayableAmount,
      pointsUsed,
      remainingPoints,
      items: discountedItems,
      success: true,
      message: 'Discount calculated successfully',
    };
  }

  private async sendOrderStatusNotification(
    userId: string,
    status: OrderStatus,
    orderId: string
  ): Promise<void> {
    try {
      // Find user notification preferences
      const userNotification = await this.notificationModel
        .findOne({ userId: new Types.ObjectId(userId) })
        .exec();

      // Check if user has ordersStatus enabled and has a device token
      if (!userNotification || !userNotification.ordersStatus || !userNotification.deviceToken) {
        console.log(
          `Skipping notification for user ${userId}: ordersStatus=${userNotification?.ordersStatus
          }, deviceToken=${!!userNotification?.deviceToken}`
        );
        return;
      }

      // Send push notification
      await this.sendPushNotification(userNotification.deviceToken, status, orderId);
      console.log(
        `Order status notification sent successfully to user ${userId} for order ${orderId}`
      );
    } catch (error) {
      console.error(
        `Failed to send order status notification to user ${userId}: ${error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }

  private async sendShipmentStatusNotification(
    userId: string,
    status: ShipmentStatus,
    orderId: string
  ): Promise<void> {
    try {
      // Find user notification preferences
      const userNotification = await this.notificationModel
        .findOne({ userId: new Types.ObjectId(userId) })
        .exec();

      // Check if user has ordersStatus enabled and has a device token
      if (!userNotification || !userNotification.ordersStatus || !userNotification.deviceToken) {
        console.log(
          `Skipping shipment notification for user ${userId}: ordersStatus=${userNotification?.ordersStatus
          }, deviceToken=${!!userNotification?.deviceToken}`
        );
        return;
      }

      // Send push notification
      await this.sendShipmentPushNotification(userNotification.deviceToken, status, orderId);
      console.log(
        `Shipment status notification sent successfully to user ${userId} for order ${orderId}`
      );
    } catch (error) {
      console.error(
        `Failed to send shipment status notification to user ${userId}: ${error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }

  private async sendPushNotification(
    registrationToken: string,
    status: OrderStatus,
    orderId: string
  ): Promise<void> {
    const url = `https://fcm.googleapis.com/v1/projects/${this.PROJECT_ID}/messages:send`;
    const token = await this.getAccessToken();

    const body = {
      message: {
        token: registrationToken,
        notification: {
          title: 'Order status updated',
          body: `Your order status is updated to ${status} for order ${orderId}`,
        },
        data: {
          orderid: orderId,
          type: 'order',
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

    console.log(`FCM response for order status notification: ${JSON.stringify(response.data)}`);
  }

  private async sendShipmentPushNotification(
    registrationToken: string,
    status: ShipmentStatus,
    orderId: string
  ): Promise<void> {
    const url = `https://fcm.googleapis.com/v1/projects/${this.PROJECT_ID}/messages:send`;
    const token = await this.getAccessToken();

    const body = {
      message: {
        token: registrationToken,
        notification: {
          title: 'Shipment status updated',
          body: `Your shipment status is updated to ${status} for order ${orderId}`,
        },
        data: {
          orderid: orderId,
          type: 'order',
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

    console.log(`FCM response for shipment status notification: ${JSON.stringify(response.data)}`);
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
