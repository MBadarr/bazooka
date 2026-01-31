import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { VendorInfoHelper } from './vendor-info.helper';
import { Vendor, VendorSchema } from '../../vendors/schemas/vendor.schema';

@Module({
  imports: [MongooseModule.forFeature([{ name: Vendor.name, schema: VendorSchema }])],
  providers: [VendorInfoHelper],
  exports: [VendorInfoHelper],
})
export class VendorInfoModule {}
