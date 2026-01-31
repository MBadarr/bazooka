import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminKycConfigurationsService } from './admin-kyc-configurations.service';
import { AdminKycConfigurationsController } from './admin-kyc-configurations.controller';
import {
  AdminKycConfiguration,
  AdminKycConfigurationSchema,
} from './schemas/admin-kyc-configuration.schema';
import { User, UserSchema } from '../users/schemas/user.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AdminKycConfiguration.name, schema: AdminKycConfigurationSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [AdminKycConfigurationsController],
  providers: [AdminKycConfigurationsService],
  exports: [AdminKycConfigurationsService],
})
export class AdminKycConfigurationsModule {}
