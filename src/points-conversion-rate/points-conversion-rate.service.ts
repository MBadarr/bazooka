import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PointsConversionRate } from './schemas/points-conversion-rate.schema';
import { CreatePointsConversionRateDto } from './dto/create-points-conversion-rate.dto';
import { UpdatePointsConversionRateDto } from './dto/update-points-conversion-rate.dto';

@Injectable()
export class PointsConversionRateService {
  constructor(
    @InjectModel(PointsConversionRate.name)
    private readonly pointsConversionRateModel: Model<PointsConversionRate>
  ) {}

  async create(dto: { points: number }): Promise<PointsConversionRate> {
    const created = new this.pointsConversionRateModel({
      earn_rate: dto.points, // Map payload 'points' to schema 'earn_rate'
    });
    return created.save();
  }

  async findAll(): Promise<PointsConversionRate[]> {
    return this.pointsConversionRateModel.find().exec();
  }

  async findOne(id: string): Promise<PointsConversionRate> {
    const doc = await this.pointsConversionRateModel.findById(id).exec();
    if (!doc) throw new NotFoundException('PointsConversionRate not found');
    return doc;
  }

  async update(id: string, dto: UpdatePointsConversionRateDto): Promise<PointsConversionRate> {
    const updated = await this.pointsConversionRateModel
      .findByIdAndUpdate(id, dto, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('PointsConversionRate not found');
    return updated;
  }

  async remove(id: string): Promise<void> {
    const doc = await this.pointsConversionRateModel.findByIdAndDelete(id).exec();
    if (!doc) throw new NotFoundException('PointsConversionRate not found');
  }
}
