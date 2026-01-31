import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Coupon, CouponSchema } from './schemas/coupon.schema';
import { CouponUsage, CouponUsageSchema } from './schemas/coupon-usage.schema';
import {
  CouponUsageHistory,
  CouponUsageHistorySchema,
} from './schemas/coupon-usage-history.schema';
import { UserPoints, UserPointsSchema } from '../loyalty/schema/user-points.schema';
import {
  UserPointsHistory,
  UserPointsHistorySchema,
} from '../loyalty/schema/points-transaction.schema';
import { Product, ProductSchema } from '../products/schemas/product.schema';
import { CouponsService } from './coupons.service';
import { CouponsController } from './coupons.controller';
import { CouponUsageValidationUtils } from './utils/coupon-usage-validation.utils';
import { CategoryValidationUtils } from './utils/category-validation.utils';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Coupon.name, schema: CouponSchema },
      { name: CouponUsage.name, schema: CouponUsageSchema },
      { name: CouponUsageHistory.name, schema: CouponUsageHistorySchema },
      { name: UserPoints.name, schema: UserPointsSchema },
      { name: UserPointsHistory.name, schema: UserPointsHistorySchema },
      { name: Product.name, schema: ProductSchema },
    ]),
  ],
  controllers: [CouponsController],
  providers: [CouponsService, CouponUsageValidationUtils, CategoryValidationUtils],
  exports: [CouponsService, CouponUsageValidationUtils, CategoryValidationUtils],
})
export class CouponsModule {}
