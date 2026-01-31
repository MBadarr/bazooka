import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HomeController } from './home.controller';
import { HomeService } from './home.service';
import { BannerController } from './banner.controller';
import { BannerService } from './banner.service';
import { Category, CategorySchema } from '../categories/schemas/category.schema';
import { Product, ProductSchema } from '../products/schemas/product.schema';
import { Vendor, VendorSchema } from '../vendors/schemas/vendor.schema';
import { Promotion, PromotionSchema } from '../promotions/schemas/promotions.schema';
import { SubCategory, SubCategorySchema } from '../subcategories/schemas/subcategory.schema';
import { Favourite, FavouriteSchema } from '../favourites/schemas/favourite.schema';
import { Banner, BannerSchema } from './schemas/banner.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Category.name, schema: CategorySchema },
      { name: Product.name, schema: ProductSchema },
      { name: Vendor.name, schema: VendorSchema },
      { name: Promotion.name, schema: PromotionSchema },
      { name: SubCategory.name, schema: SubCategorySchema },
      { name: Favourite.name, schema: FavouriteSchema },
      { name: Banner.name, schema: BannerSchema },
    ]),
  ],
  controllers: [HomeController, BannerController],
  providers: [HomeService, BannerService],
})
export class HomeModule {}
