import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, isValidObjectId } from 'mongoose';
import { LoyaltyPointsProduct } from './schema/loyalty-points-products.schema';
import { CreateLoyaltyPointsProductDto } from './dto/create-loyalty-points-product.dto';
import { UpdateLoyaltyPointsProductDto } from './dto/update-loyalty-points-product.dto';
import { QueryLoyaltyPointsProductsDto } from './dto/query-loyalty-points-products.dto';

@Injectable()
export class LoyaltyPointsProductsService {
  constructor(
    @InjectModel(LoyaltyPointsProduct.name)
    private loyaltyPointsProductModel: Model<LoyaltyPointsProduct>
  ) {}

  async create(createDto: CreateLoyaltyPointsProductDto) {
    try {
      // Check if a product with the same amount already exists
      const existingProduct = await this.loyaltyPointsProductModel.findOne({
        amount: createDto.amount,
      });

      if (existingProduct) {
        throw new ConflictException(
          `A loyalty points product with amount ${createDto.amount} already exists`
        );
      }

      const product = await this.loyaltyPointsProductModel.create(createDto);

      return {
        success: true,
        message: 'Loyalty points product created successfully',
        data: [product.toJSON()],
      };
    } catch (error) {
      if (error instanceof ConflictException) {
        throw error;
      }
      throw new BadRequestException('Failed to create loyalty points product');
    }
  }

  async findAll(query?: QueryLoyaltyPointsProductsDto) {
    const {
      page = 1,
      limit = 10,
      isActive,
      search,
      sortBy = 'sortOrder',
      sortOrder = 'asc',
    } = query || {};

    // Build filter
    const filter: Record<string, unknown> = {};
    if (isActive !== undefined) {
      filter.isActive = isActive;
    }
    if (search) {
      filter.description = { $regex: search, $options: 'i' };
    }

    // Build sort
    const sort: Record<string, 1 | -1> = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;
    if (sortBy !== 'sortOrder') {
      sort.sortOrder = 1; // Secondary sort by sortOrder
    }

    const skip = (page - 1) * limit;

    const [products, total] = await Promise.all([
      this.loyaltyPointsProductModel.find(filter).sort(sort).skip(skip).limit(limit).lean(),
      this.loyaltyPointsProductModel.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(total / limit);

    // Fetch statistical summaries
    const [totalActive, totalInactive, maxDiscount] = await Promise.all([
      this.loyaltyPointsProductModel.countDocuments({ ...filter, isActive: true }),
      this.loyaltyPointsProductModel.countDocuments({ ...filter, isActive: false }),
      this.loyaltyPointsProductModel
        .aggregate([
          { $match: filter },
          { $group: { _id: null, maxDiscount: { $max: '$discountPercentage' } } },
        ])
        .then((res) => res[0]?.maxDiscount ?? 0),
    ]);

    return {
      success: true,
      message: 'Loyalty points products retrieved successfully',
      data: products,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasv: page > 1,
        totalActive,
        totalInactive,
        maxDiscount,
      },
    };
  }

  async findActive() {
    const products = await this.loyaltyPointsProductModel
      .find({ isActive: true })
      .sort({ sortOrder: 1, amount: 1 })
      .lean();

    return {
      success: true,
      message: 'Active loyalty points products retrieved successfully',
      data: products,
    };
  }

  async findOne(id: string) {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid product ID format');
    }

    const product = await this.loyaltyPointsProductModel.findById(id).lean();

    if (!product) {
      throw new NotFoundException('Loyalty points product not found');
    }

    return {
      success: true,
      message: 'Loyalty points product retrieved successfully',
      data: [product],
    };
  }

  async update(id: string, updateDto: UpdateLoyaltyPointsProductDto) {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid product ID format');
    }

    try {
      // If updating amount, check for conflicts
      if (updateDto.amount !== undefined) {
        const existingProduct = await this.loyaltyPointsProductModel.findOne({
          amount: updateDto.amount,
          _id: { $ne: id },
        });

        if (existingProduct) {
          throw new ConflictException(
            `A loyalty points product with amount ${updateDto.amount} already exists`
          );
        }
      }

      const product = await this.loyaltyPointsProductModel
        .findByIdAndUpdate(id, updateDto, { new: true, runValidators: true })
        .lean();

      if (!product) {
        throw new NotFoundException('Loyalty points product not found');
      }

      return {
        success: true,
        message: 'Loyalty points product updated successfully',
        data: [product],
      };
    } catch (error) {
      if (error instanceof ConflictException || error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException('Failed to update loyalty points product');
    }
  }

  async remove(id: string) {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid product ID format');
    }

    const product = await this.loyaltyPointsProductModel.findByIdAndDelete(id);

    if (!product) {
      throw new NotFoundException('Loyalty points product not found');
    }

    return {
      success: true,
      message: 'Loyalty points product deleted successfully',
      data: [],
    };
  }

  async toggleStatus(id: string) {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid product ID format');
    }

    const product = await this.loyaltyPointsProductModel.findById(id);

    if (!product) {
      throw new NotFoundException('Loyalty points product not found');
    }

    product.isActive = !product.isActive;
    await product.save();

    return {
      success: true,
      message: `Loyalty points product ${
        product.isActive ? 'activated' : 'deactivated'
      } successfully`,
      data: [product.toJSON()],
    };
  }
}
