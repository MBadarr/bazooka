import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UserPointsController } from './loyalty.controller';
import { UserPointsService } from './loyalty.service';
import { LoyaltyPointsProductsController } from './loyalty-points-products.controller';
import { PublicLoyaltyPointsProductsController } from './public-loyalty-points-products.controller';
import { LoyaltyPointsProductsService } from './loyalty-points-products.service';
import { UserPoints, UserPointsSchema } from './schema/user-points.schema';
import { UserPointsHistory, UserPointsHistorySchema } from './schema/points-transaction.schema';
import {
  LoyaltyPointsProduct,
  LoyaltyPointsProductSchema,
} from './schema/loyalty-points-products.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: UserPoints.name, schema: UserPointsSchema },
      { name: UserPointsHistory.name, schema: UserPointsHistorySchema },
      { name: LoyaltyPointsProduct.name, schema: LoyaltyPointsProductSchema },
    ]),
  ],
  controllers: [
    UserPointsController,
    LoyaltyPointsProductsController,
    PublicLoyaltyPointsProductsController,
  ],
  providers: [UserPointsService, LoyaltyPointsProductsService],
  exports: [UserPointsService, LoyaltyPointsProductsService],
})
export class UserPointsModule {}
