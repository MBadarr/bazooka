import { IsNumber, Min } from 'class-validator';

export class CreatePointsConversionRateDto {
  @IsNumber()
  @Min(0)
  points!: number;
}
