import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DashboardAnalyticsController } from './dashboard-analytics.controller';
import { DashboardAnalyticsService } from './dashboard-analytics.service';
import { User, UserSchema } from '../users/schemas/user.schema';
import { Order, OrderSchema } from '../orders/schemas/order.schema';
import { Vendor, VendorSchema } from '../vendors/schemas/vendor.schema';
import { Kyc, KycSchema } from '../kyc/schemas/kyc.schema';
import { Review, ReviewSchema } from '../reviews/schemas/review.schema';
import { Category, CategorySchema } from '../categories/schemas/category.schema';
import { Product, ProductSchema } from '../products/schemas/product.schema';
import { UserPoints, UserPointsSchema } from '../loyalty/schema/user-points.schema';
import { Invoice, InvoiceSchema } from '../subscriptions/schemas/invoice.schema';
import {
  SubscriptionPlan,
  SubscriptionPlanSchema,
} from '../subscriptions/schemas/subscription-plan.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Order.name, schema: OrderSchema },
      { name: Vendor.name, schema: VendorSchema },
      { name: Kyc.name, schema: KycSchema },
      { name: Review.name, schema: ReviewSchema },
      { name: Category.name, schema: CategorySchema },
      { name: Product.name, schema: ProductSchema },
      { name: UserPoints.name, schema: UserPointsSchema },
      { name: Invoice.name, schema: InvoiceSchema },
      { name: SubscriptionPlan.name, schema: SubscriptionPlanSchema },
    ]),
  ],
  controllers: [DashboardAnalyticsController],
  providers: [DashboardAnalyticsService],
  exports: [DashboardAnalyticsService],
})
export class DashboardAnalyticsModule {}
