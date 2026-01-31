import { PartialType } from '@nestjs/mapped-types';
import { CreatePointsConversionRateDto } from './create-points-conversion-rate.dto';

export class UpdatePointsConversionRateDto extends PartialType(CreatePointsConversionRateDto) {}
