import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { KycController } from './kyc.controller';
import { KycService } from './kyc.service';
import { Kyc, KycSchema } from './schemas/kyc.schema';
import { Vendor, VendorSchema } from '../vendors/schemas/vendor.schema';
import { Product, ProductSchema } from '../products/schemas/product.schema';
import { VendorInfoModule } from '../common/helpers/vendor-info.module';
import { UserInfoModule } from '../common/helpers/user-info.module';
import { AdminKycConfigurationSchema } from '../admin-kyc-configurations';
import { KycDocuments, KycDocumentsSchema } from '../kyc-documents/schemas/kyc-documents.schema';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Kyc.name, schema: KycSchema },
      { name: Vendor.name, schema: VendorSchema },
      { name: Product.name, schema: ProductSchema },
      { name: 'admin_kyc_configurations', schema: AdminKycConfigurationSchema },
      { name: KycDocuments.name, schema: KycDocumentsSchema },
    ]),
    VendorInfoModule,
    UserInfoModule,
    NotificationsModule,
  ],
  controllers: [KycController],
  providers: [KycService],
  exports: [KycService],
})
export class KycModule {}
