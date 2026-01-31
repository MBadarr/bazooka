import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { Promotion, PromotionDocument } from './schemas/promotions.schema';
import { CreatePromotionDto } from './dto/create-promotion.dto';
import { UpdatePromotionDto } from './dto/update-promotion.dto';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import { Vendor, VendorDocument, VendorStatus } from '../vendors/schemas/vendor.schema';
import { Category } from '../categories/schemas/category.schema';
import { SubCategory } from '../subcategories/schemas/subcategory.schema';
import { DiscountCalculator } from './utils/discount-calculator.util';

@Injectable()
export class PromotionsService {
  constructor(
    @InjectModel(Promotion.name) private readonly promotionModel: Model<PromotionDocument>,
    @InjectModel(Product.name) private readonly productModel: Model<ProductDocument>,
    @InjectModel(Vendor.name) private readonly vendorModel: Model<VendorDocument>,
    @InjectModel(Category.name) private readonly categoryModel: Model<Category>,
    @InjectModel(SubCategory.name) private readonly subCategoryModel: Model<SubCategory>
  ) {}

  private normalizeRole(role: string | string[]): string {
    return Array.isArray(role) ? role[0] : role;
  }

  /**
   * Validate discount value against product prices for PRODUCT targets
   * @param dto - Promotion creation data
   * @param vendorId - Vendor ID for the promotion
   */
  private async validateDiscountAgainstProductPrices(
    dto: CreatePromotionDto,
    vendorId: Types.ObjectId
  ): Promise<void> {
    if (!dto.targets || dto.targets.length === 0) {
      return; // No targets to validate
    }

    const productTargets = dto.targets.filter((t) => t.targetType === 'PRODUCT');
    if (productTargets.length === 0) {
      return; // No product targets to validate
    }

    const productIds = productTargets.map((t) => new Types.ObjectId(t.targetId));
    const products = await this.productModel
      .find({ _id: { $in: productIds }, vendorId })
      .select('productPrice')
      .exec();

    if (products.length !== productIds.length) {
      throw new BadRequestException('One or more product targets are invalid');
    }

    // Validate discount value against each product price
    for (const product of products) {
      const isValid = DiscountCalculator.validateDiscountValue(
        product.productPrice,
        dto.discountType,
        dto.discountValue
      );

      if (!isValid) {
        const maxValue = DiscountCalculator.getMaxDiscountValue(
          product.productPrice,
          dto.discountType
        );

        const errorMessage = `Discount percentage cannot exceed 100%. Product price: ${product.productPrice} KWD`;

        throw new BadRequestException(errorMessage);
      }
    }
  }

  async create(dto: CreatePromotionDto, userId: string, role: string | string[]) {
    const normalizedRole = this.normalizeRole(role);

    let vendorId: Types.ObjectId | null = null;

    if (normalizedRole === 'vendor') {
      const vendor = await this.vendorModel.findOne({
        userId: new Types.ObjectId(userId),
        status: VendorStatus.ACTIVE,
      });
      if (!vendor) throw new ForbiddenException('Your vendor account is not active or not found');
      vendorId = vendor._id;
    } else if (normalizedRole === 'admin' || normalizedRole === 'sub_admin') {
      if (!dto.vendorId) throw new ForbiddenException('Admin/Sub-admin must provide vendorId');
      const vendor = await this.vendorModel.findOne({
        _id: new Types.ObjectId(dto.vendorId),
        status: VendorStatus.ACTIVE,
      });
      if (!vendor) throw new NotFoundException('Active vendor not found');
      vendorId = vendor._id;
    } else {
      throw new ForbiddenException('You are not allowed to create promotions');
    }

    // Validate targets existence before create
    if (dto.targets && dto.targets.length > 0) {
      await this.validateTargetsExist(dto.targets, vendorId!);
    }

    // Validate discount value against product prices for PRODUCT targets
    await this.validateDiscountAgainstProductPrices(dto, vendorId!);

    let created;
    try {
      created = await this.promotionModel.create({
        ...dto,
        vendorId,
        userId: new Types.ObjectId(userId),
      } as any);
    } catch (err: any) {
      if (err && err.code === 11000 && err.keyPattern && err.keyPattern.couponCode) {
        throw new BadRequestException('Coupon code already exists');
      }
      throw err;
    }

    // If targets include products, ensure they belong to vendor; set onSale true
    if (dto.targets && dto.targets.length > 0) {
      const productIds = dto.targets
        .filter((t) => t.targetType === 'PRODUCT')
        .map((t) => new Types.ObjectId(t.targetId));
      if (productIds.length > 0) {
        const count = await this.productModel.countDocuments({
          _id: { $in: productIds },
          vendorId,
        });
        if (count !== productIds.length) {
          await this.promotionModel.findByIdAndDelete(created._id);
          throw new ForbiddenException('One or more products do not belong to the vendor');
        }
        await this.productModel
          .updateMany(
            { _id: { $in: productIds } },
            { $set: { onSale: true, promotionId: created._id } }
          )
          .exec();
      }
    }

    return created.toJSON();
  }

  async findAll(query: any, userId: string, role: string | string[]) {
    const normalizedRole = this.normalizeRole(role);
    const filter: FilterQuery<PromotionDocument> = { deletedAt: { $exists: false } } as any;

    if (normalizedRole === 'vendor') {
      const vendor = await this.vendorModel.findOne({ userId: new Types.ObjectId(userId) });
      if (!vendor) throw new ForbiddenException('Vendor not found');
      (filter as any).vendorId = vendor._id;
    } else if (normalizedRole === 'admin' || normalizedRole === 'sub_admin') {
      if (query?.vendorId) (filter as any).vendorId = new Types.ObjectId(query.vendorId);
    } else {
      throw new ForbiddenException('You are not allowed to list promotions');
    }

    const page = query && query.page && +query.page > 0 ? +query.page : 1;
    const perpage = query && query.perpage && +query.perpage > 0 ? +query.perpage : 10;
    const skip = (page - 1) * perpage;

    const [items, totalRecords] = await Promise.all([
      this.promotionModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(perpage)
        .lean({ virtuals: true })
        .exec(),
      this.promotionModel.countDocuments(filter),
    ]);

    return {
      records: items,
      pagination: {
        totalRecords,
        page,
        limit: perpage,
        totalPages: Math.ceil(totalRecords / perpage) || 1,
      },
    };
  }

  async findOne(id: string, userId: string, role: string | string[]) {
    const normalizedRole = this.normalizeRole(role);
    const promo = await this.promotionModel.findById(id).lean({ virtuals: true });
    if (!promo || (promo as any).deletedAt) throw new NotFoundException('Promotion not found');

    if (normalizedRole === 'vendor') {
      const vendor = await this.vendorModel.findOne({ userId: new Types.ObjectId(userId) });
      if (!vendor || (promo as any).vendorId?.toString() !== vendor._id.toString()) {
        throw new ForbiddenException('You are not allowed to access this promotion');
      }
    } else if (!(normalizedRole === 'admin' || normalizedRole === 'sub_admin')) {
      throw new ForbiddenException('You are not allowed to access this promotion');
    }

    return promo;
  }

  async update(id: string, dto: UpdatePromotionDto, userId: string, role: string | string[]) {
    const normalizedRole = this.normalizeRole(role);
    const existing = await this.promotionModel.findById(id);
    if (!existing || (existing as any).deletedAt)
      throw new NotFoundException('Promotion not found');

    // Enforce vendor ownership or admin
    if (normalizedRole === 'vendor') {
      const vendor = await this.vendorModel.findOne({ userId: new Types.ObjectId(userId) });
      if (!vendor || existing.vendorId?.toString() !== vendor._id.toString()) {
        throw new ForbiddenException('You are not allowed to update this promotion');
      }
      // Vendor cannot change vendorId
      (dto as any).vendorId = undefined;
    } else if (normalizedRole === 'admin' || normalizedRole === 'sub_admin') {
      // Admin can change vendorId but must validate if provided
      if (dto.vendorId) {
        const vendor = await this.vendorModel.findOne({
          _id: new Types.ObjectId(dto.vendorId),
          status: VendorStatus.ACTIVE,
        });
        if (!vendor) throw new NotFoundException('Active vendor not found');
      }
    } else {
      throw new ForbiddenException('You are not allowed to update promotions');
    }

    // Validate targets existence before update (if provided)
    if (dto.targets && dto.targets.length > 0) {
      const effectiveVendorId = (
        dto.vendorId ? new Types.ObjectId(dto.vendorId) : existing.vendorId
      ) as Types.ObjectId;
      await this.validateTargetsExist(dto.targets, effectiveVendorId);
    }

    // Validate discount value against product prices if discount fields are being updated
    if (dto.discountType || dto.discountValue || dto.targets) {
      const effectiveVendorId = (
        dto.vendorId ? new Types.ObjectId(dto.vendorId) : existing.vendorId
      ) as Types.ObjectId;

      const validationDto: CreatePromotionDto = {
        ...dto,
        discountType: dto.discountType || existing.discountType,
        discountValue: dto.discountValue || existing.discountValue,
        targets: dto.targets || existing.targets,
      } as CreatePromotionDto;

      await this.validateDiscountAgainstProductPrices(validationDto, effectiveVendorId);
    }

    let updated;
    try {
      updated = await this.promotionModel
        .findByIdAndUpdate(id, { $set: dto }, { new: true })
        .exec();
    } catch (err: any) {
      if (err && err.code === 11000 && err.keyPattern && err.keyPattern.couponCode) {
        throw new BadRequestException('Coupon code already exists');
      }
      throw err;
    }

    if (!updated) throw new NotFoundException('Promotion not found');

    // If product targets changed, sync product onSale and promotionId
    if (dto.targets) {
      const productIds = dto.targets
        .filter((t) => t.targetType === 'PRODUCT')
        .map((t) => new Types.ObjectId(t.targetId));

      // Clear previous links for this promo
      await this.productModel
        .updateMany(
          { promotionId: updated._id },
          { $set: { onSale: false }, $unset: { promotionId: '' } }
        )
        .exec();

      if (productIds.length > 0) {
        await this.productModel
          .updateMany(
            { _id: { $in: productIds } },
            { $set: { onSale: true, promotionId: updated._id } }
          )
          .exec();
      }
    }

    return updated.toJSON();
  }

  private async validateTargetsExist(
    targets: { targetType: string; targetId: string }[],
    vendorId: Types.ObjectId
  ) {
    const productIds: Types.ObjectId[] = [];
    const categoryIds: Types.ObjectId[] = [];
    const subCategoryIds: Types.ObjectId[] = [];
    const vendorIds: Types.ObjectId[] = [];

    for (const t of targets) {
      if (t.targetType === 'PRODUCT') productIds.push(new Types.ObjectId(t.targetId));
      else if (t.targetType === 'CATEGORY') categoryIds.push(new Types.ObjectId(t.targetId));
      else if (t.targetType === 'SUBCATEGORY') subCategoryIds.push(new Types.ObjectId(t.targetId));
      else if (t.targetType === 'VENDOR') vendorIds.push(new Types.ObjectId(t.targetId));
      else if (t.targetType === 'CART') {
        // skip DB validation
      } else {
        throw new BadRequestException('Invalid targetType');
      }
    }

    // Validate products belong to same vendor
    if (productIds.length > 0) {
      const count = await this.productModel.countDocuments({ _id: { $in: productIds }, vendorId });
      if (count !== productIds.length)
        throw new BadRequestException('One or more product targets are invalid');
    }

    if (categoryIds.length > 0) {
      const count = await this.categoryModel.countDocuments({ _id: { $in: categoryIds } });
      if (count !== categoryIds.length)
        throw new BadRequestException('One or more category targets are invalid');
    }

    if (subCategoryIds.length > 0) {
      const count = await this.subCategoryModel.countDocuments({ _id: { $in: subCategoryIds } });
      if (count !== subCategoryIds.length)
        throw new BadRequestException('One or more subcategory targets are invalid');
    }

    if (vendorIds.length > 0) {
      const count = await this.vendorModel.countDocuments({ _id: { $in: vendorIds } });
      if (count !== vendorIds.length)
        throw new BadRequestException('One or more vendor targets are invalid');
    }
  }

  async remove(id: string, userId: string, role: string | string[]) {
    const normalizedRole = this.normalizeRole(role);
    const existing = await this.promotionModel.findById(id);
    if (!existing || (existing as any).deletedAt)
      throw new NotFoundException('Promotion not found');

    if (normalizedRole === 'vendor') {
      const vendor = await this.vendorModel.findOne({ userId: new Types.ObjectId(userId) });
      if (!vendor || existing.vendorId?.toString() !== vendor._id.toString()) {
        throw new ForbiddenException('You are not allowed to delete this promotion');
      }
    } else if (!(normalizedRole === 'admin' || normalizedRole === 'sub_admin')) {
      throw new ForbiddenException('You are not allowed to delete promotions');
    }

    const updated = await this.promotionModel
      .findByIdAndUpdate(id, { $set: { deletedAt: new Date() } }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('Promotion not found');

    // Unset onSale and promotionId for products linked to this promo
    await this.productModel
      .updateMany(
        { promotionId: updated._id },
        { $set: { onSale: false }, $unset: { promotionId: '' } }
      )
      .exec();

    return { success: true } as const;
  }
}
