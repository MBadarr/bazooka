import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Order, OrderSchema } from './schemas/order.schema';
import { OrdersService } from './orders.service';
import { OrdersController } from './orders.controller';
import { Product, ProductSchema } from '../products/schemas/product.schema';
import { CouponsModule } from '../coupons';
import { Coupon, CouponSchema } from '../coupons/schemas/coupon.schema';
import { CouponUsage, CouponUsageSchema } from '../coupons/schemas/coupon-usage.schema';
import { Promotion, PromotionSchema } from '../promotions/schemas/promotions.schema';
import { Vendor, VendorSchema } from '../vendors/schemas/vendor.schema';
import { UserPointsModule } from '../loyalty/loyalty.module';
import { UserPoints, UserPointsSchema } from '../loyalty/schema/user-points.schema';
import {
  UserPointsHistory,
  UserPointsHistorySchema,
} from '../loyalty/schema/points-transaction.schema';
import { NotificationsModule } from '../notifications/notifications.module';
import { Notification, NotificationSchema } from '../notifications/schemas/notification.schema';
import {
  PayoutPolicies,
  PayoutPoliciesSchema,
} from '../payout-policies/schemas/payout-policies.schema';
import { PayoutPoliciesModule } from '../payout-policies/payout-policies.module';
import {
  PointsConversionRate,
  PointsConversionRateSchema,
} from '../points-conversion-rate/schemas/points-conversion-rate.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Order.name, schema: OrderSchema },
      { name: Product.name, schema: ProductSchema },
      { name: Promotion.name, schema: PromotionSchema },
      { name: Vendor.name, schema: VendorSchema },
      { name: Coupon.name, schema: CouponSchema },
      { name: CouponUsage.name, schema: CouponUsageSchema },
      { name: UserPoints.name, schema: UserPointsSchema },
      { name: UserPointsHistory.name, schema: UserPointsHistorySchema },
      { name: Notification.name, schema: NotificationSchema },
      { name: PayoutPolicies.name, schema: PayoutPoliciesSchema },
      { name: PointsConversionRate.name, schema: PointsConversionRateSchema },
    ]),
    CouponsModule,
    UserPointsModule,
    NotificationsModule,
    PayoutPoliciesModule,
  ],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
