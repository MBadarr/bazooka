import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { Product, ProductSchema } from './schemas/product.schema';
import { Vendor, VendorSchema } from '../vendors/schemas/vendor.schema';
import { Kyc, KycSchema } from '../kyc/schemas/kyc.schema';
import { Favourite, FavouriteSchema } from '../favourites/schemas/favourite.schema';
import { Promotion, PromotionSchema } from '../promotions/schemas/promotions.schema';
import { Category, CategorySchema } from '../categories/schemas/category.schema';
import { SubCategory, SubCategorySchema } from '../subcategories/schemas/subcategory.schema';
import { NotificationsModule } from '../notifications/notifications.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Product.name, schema: ProductSchema },
      { name: Vendor.name, schema: VendorSchema },
      { name: Kyc.name, schema: KycSchema },
      { name: Favourite.name, schema: FavouriteSchema },
      { name: Promotion.name, schema: PromotionSchema },
      { name: Category.name, schema: CategorySchema },
      { name: SubCategory.name, schema: SubCategorySchema },
    ]),
    NotificationsModule,
    SubscriptionsModule,
  ],
  controllers: [ProductsController],
  providers: [ProductsService],
})
export class ProductsModule {}
