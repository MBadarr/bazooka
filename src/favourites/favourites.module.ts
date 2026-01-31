import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FavouritesService } from './favourites.service';
import { FavouritesController } from './favourites.controller';
import { Favourite, FavouriteSchema } from './schemas/favourite.schema';
import { ProductSchema } from '../products/schemas/product.schema';
import { VendorSchema } from '../vendors/schemas/vendor.schema';
import { CategorySchema } from '../categories/schemas/category.schema';
import { SubCategorySchema } from '../subcategories/schemas/subcategory.schema';
import { PromotionSchema } from '../promotions/schemas/promotions.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Favourite.name, schema: FavouriteSchema },
      { name: 'products', schema: ProductSchema },
      { name: 'vendors', schema: VendorSchema },
      { name: 'categories', schema: CategorySchema },
      { name: 'subcategories', schema: SubCategorySchema },
      { name: 'promotions', schema: PromotionSchema },
    ]),
  ],
  controllers: [FavouritesController],
  providers: [FavouritesService],
  exports: [FavouritesService],
})
export class FavouritesModule {}
