import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CmsManagementController } from './cms-management.controller';
import { CmsManagementService } from './cms-management.service';
import { CmsManagement, CmsManagementSchema } from './schemas/cms-management.schema';

@Module({
  imports: [MongooseModule.forFeature([{ name: CmsManagement.name, schema: CmsManagementSchema }])],
  controllers: [CmsManagementController],
  providers: [CmsManagementService],
  exports: [CmsManagementService],
})
export class CmsManagementModule {}
