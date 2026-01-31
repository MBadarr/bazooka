import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  PointsConversionRate,
  PointsConversionRateSchema,
} from './schemas/points-conversion-rate.schema';
import { PointsConversionRateService } from './points-conversion-rate.service';
import { PointsConversionRateController } from './points-conversion-rate.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PointsConversionRate.name, schema: PointsConversionRateSchema },
    ]),
  ],
  providers: [PointsConversionRateService],
  controllers: [PointsConversionRateController],
})
export class PointsConversionRateModule {}
