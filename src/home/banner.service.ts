import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Banner, BannerDocument } from './schemas/banner.schema';
import { CreateBannerDto } from './dto/create-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';
import { Promotion, PromotionDocument } from '../promotions/schemas/promotions.schema';

@Injectable()
export class BannerService {
  constructor(
    @InjectModel(Banner.name) private readonly bannerModel: Model<BannerDocument>,
    @InjectModel(Promotion.name) private readonly promotionModel: Model<PromotionDocument>
  ) {}

  async create(createBannerDto: CreateBannerDto): Promise<BannerDocument> {
    try {
      // Validate newArrivals and promotionId relationship
      this.validateNewArrivalsPromotionId(
        createBannerDto.newArrivals ?? false,
        createBannerDto.promotionId
      );

      // Validate vendorId matches promotion vendorId if promotionId is provided
      if (createBannerDto.promotionId) {
        await this.validateVendorIdMatchesPromotion(
          createBannerDto.vendorId,
          createBannerDto.promotionId
        );
      }

      const banner = new this.bannerModel({
        ...createBannerDto,
        vendorId: new Types.ObjectId(createBannerDto.vendorId),
        promotionId: createBannerDto.promotionId
          ? new Types.ObjectId(createBannerDto.promotionId)
          : undefined,
      });
      return await banner.save();
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException('Failed to create banner');
    }
  }

  async findAll(): Promise<BannerDocument[]> {
    return await this.bannerModel
      .find({ deletedAt: { $exists: false } })
      .sort({ createdAt: -1 })
      .exec();
  }

  async update(id: string, updateBannerDto: UpdateBannerDto): Promise<BannerDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid banner ID');
    }

    // Get current banner first for validation
    const currentBanner = await this.bannerModel
      .findOne({
        _id: new Types.ObjectId(id),
        deletedAt: { $exists: false },
      })
      .exec();

    if (!currentBanner) {
      throw new NotFoundException('Banner not found');
    }

    // Validate newArrivals and promotionId relationship if either is being updated
    if (updateBannerDto.newArrivals !== undefined || updateBannerDto.promotionId !== undefined) {
      const newArrivals =
        updateBannerDto.newArrivals !== undefined
          ? updateBannerDto.newArrivals
          : currentBanner.newArrivals;
      const promotionId =
        updateBannerDto.promotionId !== undefined
          ? updateBannerDto.promotionId
          : currentBanner.promotionId?.toString();

      this.validateNewArrivalsPromotionId(newArrivals, promotionId);
    }

    // Validate vendorId matches promotion vendorId if promotionId is being updated
    if (updateBannerDto.promotionId !== undefined && updateBannerDto.promotionId !== '') {
      const vendorId = updateBannerDto.vendorId || currentBanner.vendorId?.toString();
      if (vendorId) {
        await this.validateVendorIdMatchesPromotion(vendorId, updateBannerDto.promotionId);
      }
    }

    const updateData: any = { ...updateBannerDto };

    if (updateBannerDto.vendorId) {
      updateData.vendorId = new Types.ObjectId(updateBannerDto.vendorId);
    }

    if (updateBannerDto.promotionId) {
      updateData.promotionId = new Types.ObjectId(updateBannerDto.promotionId);
    } else if (updateBannerDto.promotionId === '') {
      updateData.promotionId = undefined;
    }

    const banner = await this.bannerModel
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(id),
          deletedAt: { $exists: false },
        },
        updateData,
        { new: true }
      )
      .exec();

    if (!banner) {
      throw new NotFoundException('Banner not found');
    }

    return banner;
  }

  async remove(id: string): Promise<void> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid banner ID');
    }

    try {
      await this.bannerModel
        .findOneAndUpdate(
          {
            _id: new Types.ObjectId(id),
            deletedAt: { $exists: false },
          },
          { deletedAt: new Date() },
          { new: true }
        )
        .exec();
    } catch (error) {
      throw new NotFoundException('Banner not found');
    }
  }

  private validateNewArrivalsPromotionId(newArrivals: boolean, promotionId?: string): void {
    if (newArrivals && promotionId && promotionId !== '') {
      throw new BadRequestException('promotionId must be empty when newArrivals is true');
    }

    if (!newArrivals && (!promotionId || promotionId === '')) {
      throw new BadRequestException('promotionId is required when newArrivals is false');
    }
  }

  async getAllPromotions(): Promise<{ id: string; title: string; arabicTitle?: string }[]> {
    const today = new Date();
    today.setHours(0, 0, 0, 0); // Set to start of today

    const promotions = await this.promotionModel
      .find({
        deletedAt: { $exists: false },
        promotionStartAt: { $gte: today },
        promotionEndAt: { $gte: today },
      })
      .select('_id title arabicTitle')
      .lean()
      .exec();

    return promotions.map((promotion) => ({
      id: promotion._id.toString(),
      title: promotion.title,
      arabicTitle: promotion.arabicTitle,
    }));
  }

  private async validateVendorIdMatchesPromotion(
    vendorId: string,
    promotionId: string
  ): Promise<void> {
    if (!Types.ObjectId.isValid(promotionId)) {
      throw new BadRequestException('Invalid promotion ID');
    }

    const promotion = await this.promotionModel
      .findOne({
        _id: new Types.ObjectId(promotionId),
        deletedAt: { $exists: false },
      })
      .exec();

    if (!promotion) {
      throw new BadRequestException('Promotion not found');
    }

    if (promotion.vendorId !== vendorId) {
      throw new BadRequestException('Banner vendorId must match the promotion vendorId');
    }
  }
}
