import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Vendor, VendorSchema } from './schemas/vendor.schema';
import { VendorsService } from './vendors.service';
import { VendorsController } from './vendors.controller';
import { Kyc, KycSchema } from '../kyc/schemas/kyc.schema';
import { KycDocuments, KycDocumentsSchema } from '../kyc-documents/schemas/kyc-documents.schema';
import { Product, ProductSchema } from '../products/schemas/product.schema';
import { UserInfoModule } from '../common/helpers/user-info.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Vendor.name, schema: VendorSchema },
      { name: Kyc.name, schema: KycSchema },
      { name: KycDocuments.name, schema: KycDocumentsSchema },
      { name: Product.name, schema: ProductSchema },
    ]),
    UserInfoModule,
    NotificationsModule,
  ],
  controllers: [VendorsController],
  providers: [VendorsService],
  exports: [VendorsService],
})
export class VendorsModule {}
