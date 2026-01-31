import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  AdminKycConfiguration,
  AdminKycConfigurationDocument,
} from './schemas/admin-kyc-configuration.schema';
import { CreateAdminKycConfigurationDto } from './dto/create-admin-kyc-configuration.dto';
import { UpdateAdminKycConfigurationDto } from './dto/update-admin-kyc-configuration.dto';
import { PaginationDto } from './dto/pagination.dto';
import { AdminKycConfigurationListResponseDto } from './dto/admin-kyc-configuration-list-response.dto';

@Injectable()
export class AdminKycConfigurationsService {
  constructor(
    @InjectModel(AdminKycConfiguration.name)
    private adminKycConfigurationModel: Model<AdminKycConfigurationDocument>
  ) {}

  async create(createDto: CreateAdminKycConfigurationDto, userId: string): Promise<any> {
    try {
      const adminKycConfiguration = new this.adminKycConfigurationModel({
        ...createDto,
        userId: new Types.ObjectId(userId),
        isRequired: createDto.isRequired ?? false,
        isActive: createDto.isActive ?? true,
        imageUrl: createDto.imageUrl ?? [],
      });

      const savedConfig = await adminKycConfiguration.save();
      return await this.findOne(savedConfig._id.toString());
    } catch (error) {
      throw new BadRequestException('Failed to create admin KYC configuration');
    }
  }

  async findAll(): Promise<any[]> {
    return await this.adminKycConfigurationModel
      .find()
      .populate('userId', 'email phoneE164')
      .sort({ createdAt: -1 })
      .lean()
      .exec();
  }

  async findAllPaginated(
    paginationDto: PaginationDto
  ): Promise<AdminKycConfigurationListResponseDto> {
    const { page = 1, perPage = 10 } = paginationDto;
    const skip = (page - 1) * perPage;

    const [data, total] = await Promise.all([
      this.adminKycConfigurationModel
        .find()
        .populate('userId', 'email phoneE164')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(perPage)
        .lean()
        .exec(),
      this.adminKycConfigurationModel.countDocuments().exec(),
    ]);

    const totalPages = Math.ceil(total / perPage);

    return {
      records: data as any,
      pagination: {
        totalRecords: total,
        page,
        limit: perPage,
        totalPages,
      },
    };
  }

  async findActive(): Promise<any[]> {
    return await this.adminKycConfigurationModel
      .find({ isActive: true })
      .populate('userId', 'email phoneE164')
      .sort({ createdAt: -1 })
      .lean()
      .exec();
  }

  async findRequired(): Promise<any[]> {
    return await this.adminKycConfigurationModel
      .find({ isRequired: true, isActive: true })
      .populate('userId', 'email phoneE164')
      .sort({ createdAt: -1 })
      .lean()
      .exec();
  }

  async findOne(id: string): Promise<any> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid ID format');
    }

    const adminKycConfiguration = await this.adminKycConfigurationModel
      .findById(id)
      .populate('userId', 'email phoneE164')
      .lean()
      .exec();

    if (!adminKycConfiguration) {
      throw new NotFoundException('Admin KYC configuration not found');
    }

    return adminKycConfiguration as any;
  }

  async update(id: string, updateDto: UpdateAdminKycConfigurationDto): Promise<any> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid ID format');
    }

    const adminKycConfiguration = await this.adminKycConfigurationModel
      .findByIdAndUpdate(id, updateDto, { new: true })
      .populate('userId', 'email phoneE164')
      .lean()
      .exec();

    if (!adminKycConfiguration) {
      throw new NotFoundException('Admin KYC configuration not found');
    }

    return adminKycConfiguration as any;
  }

  async remove(id: string): Promise<void> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid ID format');
    }

    const result = await this.adminKycConfigurationModel.findByIdAndDelete(id).exec();

    if (!result) {
      throw new NotFoundException('Admin KYC configuration not found');
    }
  }

  async toggleActive(id: string): Promise<any> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid ID format');
    }

    const adminKycConfiguration = await this.adminKycConfigurationModel.findById(id).exec();

    if (!adminKycConfiguration) {
      throw new NotFoundException('Admin KYC configuration not found');
    }

    adminKycConfiguration.isActive = !adminKycConfiguration.isActive;
    const savedConfig = await adminKycConfiguration.save();
    return await this.findOne(savedConfig._id.toString());
  }

  async toggleRequired(id: string): Promise<any> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid ID format');
    }

    const adminKycConfiguration = await this.adminKycConfigurationModel.findById(id).exec();

    if (!adminKycConfiguration) {
      throw new NotFoundException('Admin KYC configuration not found');
    }

    adminKycConfiguration.isRequired = !adminKycConfiguration.isRequired;
    const savedConfig = await adminKycConfiguration.save();
    return await this.findOne(savedConfig._id.toString());
  }
}
