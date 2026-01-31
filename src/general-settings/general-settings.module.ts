import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GeneralSettingsController } from './general-settings.controller';
import { GeneralSettingsService } from './general-settings.service';
import { GeneralSettings, GeneralSettingsSchema } from './schemas/general-settings.schema';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: GeneralSettings.name, schema: GeneralSettingsSchema }]),
  ],
  controllers: [GeneralSettingsController],
  providers: [GeneralSettingsService],
  exports: [GeneralSettingsService],
})
export class GeneralSettingsModule {}
