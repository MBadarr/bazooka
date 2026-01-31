import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { GeneralSettings, GeneralSettingsDocument } from './schemas/general-settings.schema';
import { CreateGeneralSettingsDto } from './dto/create-general-settings.dto';
import { UpdateGeneralSettingsDto } from './dto/update-general-settings.dto';

@Injectable()
export class GeneralSettingsService {
  constructor(
    @InjectModel(GeneralSettings.name)
    private readonly generalSettingsModel: Model<GeneralSettingsDocument>
  ) {}

  async create(dto: CreateGeneralSettingsDto) {
    const settings = await this.generalSettingsModel.create(dto);
    return this.mapIdString(settings.toJSON());
  }

  async findAll() {
    const docs = await this.generalSettingsModel.find().sort({ createdAt: -1 }).lean();
    return docs.map((doc) => this.mapIdString(doc));
  }

  async findOne(id: string) {
    const doc = await this.generalSettingsModel.findById(id).lean();
    if (!doc) throw new NotFoundException('General settings not found');
    return this.mapIdString(doc);
  }

  async update(id: string, dto: UpdateGeneralSettingsDto) {
    const updated = await this.generalSettingsModel
      .findByIdAndUpdate(id, { $set: dto }, { new: true })
      .lean();
    if (!updated) throw new NotFoundException('General settings not found');
    return this.mapIdString(updated);
  }

  async remove(id: string) {
    const deleted = await this.generalSettingsModel.findByIdAndDelete(id).lean();
    if (!deleted) throw new NotFoundException('General settings not found');
    return { deleted: true };
  }

  private mapIdString<T extends { _id?: any }>(doc: T): any {
    if (!doc) return doc as any;
    const ret: any = { ...doc };
    if (ret._id != null) {
      ret.id = ret._id.toString();
      delete ret._id;
    }
    return ret;
  }
}
