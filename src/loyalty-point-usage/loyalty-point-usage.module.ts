import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { LoyaltyPointUsageController } from './loyalty-point-usage.controller';
import { LoyaltyPointUsageService } from './loyalty-point-usage.service';
import { LoyaltyPurchased, LoyaltyPurchasedSchema } from './schema/loyalty-purchased.schema';
import {
  LoyaltyPointsProduct,
  LoyaltyPointsProductSchema,
} from '../loyalty/schema/loyalty-points-products.schema';
import { UserPoints, UserPointsSchema } from '../loyalty/schema/user-points.schema';
import {
  UserPointsHistory,
  UserPointsHistorySchema,
} from '../loyalty/schema/points-transaction.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: LoyaltyPurchased.name, schema: LoyaltyPurchasedSchema },
      { name: LoyaltyPointsProduct.name, schema: LoyaltyPointsProductSchema },
      { name: UserPoints.name, schema: UserPointsSchema },
      { name: UserPointsHistory.name, schema: UserPointsHistorySchema },
    ]),
  ],
  controllers: [LoyaltyPointUsageController],
  providers: [LoyaltyPointUsageService],
  exports: [LoyaltyPointUsageService],
})
export class LoyaltyPointUsageModule {}
