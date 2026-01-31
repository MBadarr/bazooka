import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CmsManagement, CmsManagementDocument } from './schemas/cms-management.schema';
import { CreateCmsManagementDto } from './dto/create-cms-management.dto';
import { UpdateCmsManagementDto } from './dto/update-cms-management.dto';

@Injectable()
export class CmsManagementService {
  constructor(
    @InjectModel(CmsManagement.name)
    private readonly cmsManagementModel: Model<CmsManagementDocument>
  ) {}

  async create(dto: CreateCmsManagementDto) {
    const cms = await this.cmsManagementModel.create(dto);
    return this.mapIdString(cms.toJSON());
  }

  async findAll() {
    const docs = await this.cmsManagementModel.find().sort({ createdAt: -1 }).lean();
    return docs.map((doc) => this.mapIdString(doc));
  }

  async findOne(id: string) {
    const doc = await this.cmsManagementModel.findById(id).lean();
    if (!doc) throw new NotFoundException('CMS management not found');
    return this.mapIdString(doc);
  }

  async update(id: string, dto: UpdateCmsManagementDto) {
    const updated = await this.cmsManagementModel
      .findByIdAndUpdate(id, { $set: dto }, { new: true })
      .lean();
    if (!updated) throw new NotFoundException('CMS management not found');
    return this.mapIdString(updated);
  }

  async remove(id: string) {
    const deleted = await this.cmsManagementModel.findByIdAndDelete(id).lean();
    if (!deleted) throw new NotFoundException('CMS management not found');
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
