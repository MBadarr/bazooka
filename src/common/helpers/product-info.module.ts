import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { VendorInfoHelper } from './vendor-info.helper';
import { UserInfoHelper } from './user-info.helper';
import { CategoryInfoHelper } from './category-info.helper';
import { SubCategoryInfoHelper } from './subcategory-info.helper';
import { PromotionInfoHelper } from './promotion-info.helper';
import { ProductComprehensiveHelper } from './product-comprehensive.helper';
import { Vendor, VendorSchema } from '../../vendors/schemas/vendor.schema';
import { User, UserSchema } from '../../users/schemas/user.schema';
import { Category, CategorySchema } from '../../categories/schemas/category.schema';
import { SubCategory, SubCategorySchema } from '../../subcategories/schemas/subcategory.schema';
import { Promotion, PromotionSchema } from '../../promotions/schemas/promotions.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Vendor.name, schema: VendorSchema },
      { name: User.name, schema: UserSchema },
      { name: Category.name, schema: CategorySchema },
      { name: SubCategory.name, schema: SubCategorySchema },
      { name: Promotion.name, schema: PromotionSchema },
    ]),
  ],
  providers: [
    VendorInfoHelper,
    UserInfoHelper,
    CategoryInfoHelper,
    SubCategoryInfoHelper,
    PromotionInfoHelper,
    ProductComprehensiveHelper,
  ],
  exports: [
    VendorInfoHelper,
    UserInfoHelper,
    CategoryInfoHelper,
    SubCategoryInfoHelper,
    PromotionInfoHelper,
    ProductComprehensiveHelper,
  ],
})
export class ProductInfoModule {}
