import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { KycDocumentsController } from './kyc-documents.controller';
import { KycDocumentsService } from './kyc-documents.service';
import { KycDocuments, KycDocumentsSchema } from './schemas/kyc-documents.schema';
import { KycSchema } from '../kyc/schemas/kyc.schema';
import { AdminKycConfigurationSchema } from '../admin-kyc-configurations';
import { Vendor, VendorSchema } from '../vendors/schemas/vendor.schema';
import { Product, ProductSchema } from '../products/schemas/product.schema';
import { Profile, ProfileSchema } from '../profiles/schemas/profile.schema';
import { User, UserSchema } from '../users/schemas/user.schema';
import { VendorInfoModule } from '../common/helpers/vendor-info.module';
import { UserInfoModule } from '../common/helpers/user-info.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: KycDocuments.name, schema: KycDocumentsSchema },
      { name: 'kyc', schema: KycSchema },
      { name: 'admin_kyc_configurations', schema: AdminKycConfigurationSchema },
      { name: Vendor.name, schema: VendorSchema },
      { name: Product.name, schema: ProductSchema },
      { name: Profile.name, schema: ProfileSchema },
      { name: User.name, schema: UserSchema },
    ]),
    VendorInfoModule,
    UserInfoModule,
    NotificationsModule,
  ],
  controllers: [KycDocumentsController],
  providers: [KycDocumentsService],
  exports: [KycDocumentsService],
})
export class KycDocumentsModule {}
