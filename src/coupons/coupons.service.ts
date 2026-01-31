import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { CouponUsageLimitExceededException } from './exceptions/coupon-usage-limit-exceeded.exception';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Coupon, CouponDocument, CouponType } from './schemas/coupon.schema';
import { CouponUsage, CouponUsageDocument } from './schemas/coupon-usage.schema';
import {
  CouponUsageHistory,
  CouponUsageHistoryDocument,
  UsageStatus,
} from './schemas/coupon-usage-history.schema';
import { UserPoints } from '../loyalty/schema/user-points.schema';
import { UserPointsHistory } from '../loyalty/schema/points-transaction.schema';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { UpdateCouponDto } from './dto/update-coupon.dto';
import { ApplyCouponDto, CouponApplicationResultDto, CartItemDto } from './dto/apply-coupon.dto';
import { CreateRedemptionCouponDto } from './dto/create-redemption-coupon.dto';
import { RedemptionCouponResponseDto } from './dto/redemption-coupon-response.dto';
import { UserCouponStatusDto, CouponStatus } from './dto/user-coupon-status.dto';
import { UserCouponsResponseDto } from './dto/user-coupons-response.dto';
import {
  UsageValidationContext,
  CreateUsageHistoryDto,
  UpdateUsageStatusDto,
  UsageHistoryFilters,
  UsageMetrics,
} from './interfaces/coupon-usage.interfaces';
import { CouponUsageValidationUtils } from './utils/coupon-usage-validation.utils';
import {
  CategoryValidationUtils,
  CategoryEligibilityResult,
} from './utils/category-validation.utils';
import { Product, ProductDocument } from '../products/schemas/product.schema';

export interface CouponFilters {
  type?: CouponType;
  applicableVendors?: string[];
  applicableProducts?: string[];
  isActive?: boolean;
  validFrom?: Date;
  validTo?: Date;
}

@Injectable()
export class CouponsService {
  constructor(
    @InjectModel(Coupon.name) private couponModel: Model<CouponDocument>,
    @InjectModel(CouponUsage.name) private couponUsageModel: Model<CouponUsageDocument>,
    @InjectModel(CouponUsageHistory.name)
    private usageHistoryModel: Model<CouponUsageHistoryDocument>,
    @InjectModel(UserPoints.name) private userPointsModel: Model<UserPoints>,
    @InjectModel(UserPointsHistory.name) private userPointsHistoryModel: Model<UserPointsHistory>,
    @InjectModel(Product.name) private productModel: Model<ProductDocument>,
    private readonly validationUtils: CouponUsageValidationUtils,
    private readonly categoryUtils: CategoryValidationUtils
  ) {}

  async create(createCouponDto: CreateCouponDto, userId: string): Promise<Coupon> {
    // Check if coupon code already exists
    const existingCoupon = await this.couponModel.findOne({
      code: createCouponDto.code.toUpperCase(),
    });

    if (existingCoupon) {
      throw new ConflictException('Coupon code already exists');
    }

    // Validate date range
    const validFrom = new Date(createCouponDto.validFrom);
    const validTo = new Date(createCouponDto.validTo);

    if (validTo <= validFrom) {
      throw new BadRequestException('Valid to date must be after valid from date');
    }

    // Validate type-specific requirements
    this.validateCouponTypeRequirements(createCouponDto);

    // Validate category hierarchy if category fields are provided
    if (createCouponDto.categoryEligibility) {
      const categoryValidation = this.categoryUtils.validateCategoryHierarchy(
        createCouponDto.applicableCategories || [],
        createCouponDto.excludedCategories || [],
        createCouponDto.applicableSubcategories || []
      );

      if (!categoryValidation.isValid) {
        throw new BadRequestException(
          `Category validation failed: ${categoryValidation.errors.join(', ')}`
        );
      }
    }

    const couponData: any = {
      ...createCouponDto,
      code: createCouponDto.code.toUpperCase(),
      validFrom,
      validTo,
      userId: new Types.ObjectId(userId),
      applicableProducts:
        createCouponDto.applicableProducts?.map((id) => new Types.ObjectId(id)) || [],
      applicableVendors:
        createCouponDto.applicableVendors?.map((id) => new Types.ObjectId(id)) || [],
      applicableUsers: createCouponDto.applicableUsers?.map((id) => new Types.ObjectId(id)) || [],
      applicableCategories:
        createCouponDto.applicableCategories?.map((id) => new Types.ObjectId(id)) || [],
      excludedCategories:
        createCouponDto.excludedCategories?.map((id) => new Types.ObjectId(id)) || [],
      applicableSubcategories:
        createCouponDto.applicableSubcategories?.map((id) => new Types.ObjectId(id)) || [],
      variantEligibility:
        createCouponDto.variantEligibility?.map((id) => new Types.ObjectId(id)) || [],
      categoryDiscounts:
        createCouponDto.categoryDiscounts?.map((cd) => ({
          ...cd,
          categoryId: new Types.ObjectId(cd.categoryId),
        })) || [],
    };

    if (createCouponDto.bogoConfig) {
      couponData.bogoConfig = {
        ...createCouponDto.bogoConfig,
        applicableProducts:
          createCouponDto.bogoConfig.applicableProducts?.map((id) => new Types.ObjectId(id)) || [],
      };
    }

    const coupon = new this.couponModel(couponData);
    return coupon.save();
  }

  async findAll(filters?: CouponFilters): Promise<Coupon[]> {
    const query: any = {};

    if (filters?.type) {
      query.type = filters.type;
    }

    if (filters?.applicableVendors?.length) {
      query.applicableVendors = {
        $in: filters.applicableVendors.map((id) => new Types.ObjectId(id)),
      };
    }

    if (filters?.applicableProducts?.length) {
      query.applicableProducts = {
        $in: filters.applicableProducts.map((id) => new Types.ObjectId(id)),
      };
    }

    if (filters?.isActive !== undefined) {
      query.isActive = filters.isActive;
    }

    if (filters?.validFrom || filters?.validTo) {
      query.validFrom = {};
      if (filters.validFrom) {
        query.validFrom.$gte = filters.validFrom;
      }
      if (filters.validTo) {
        query.validFrom.$lte = filters.validTo;
      }
    }

    const coupons = await this.couponModel.find(query).sort({ createdAt: -1 }).exec();

    // Calculate real-time usage count for each coupon
    const couponsWithUsageCount = await Promise.all(
      coupons.map(async (coupon) => {
        // Count successful usages from usage history
        const usageCount = await this.usageHistoryModel.countDocuments({
          couponId: coupon._id,
          status: { $in: ['applied', 'pending'] }, // Count both applied and pending as valid usage
        });

        // Update the coupon object with real-time usage count
        const couponObj = coupon.toObject();
        couponObj.usageCount = usageCount;

        return couponObj;
      })
    );

    return couponsWithUsageCount as any;
  }

  async findAllPaginated(
    filters?: CouponFilters,
    pagination?: { page?: string; perpage?: string }
  ): Promise<{
    records: Coupon[];
    pagination: {
      totalRecords: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  }> {
    const query: any = {};

    if (filters?.type) {
      query.type = filters.type;
    }

    if (filters?.applicableVendors?.length) {
      query.applicableVendors = {
        $in: filters.applicableVendors.map((id) => new Types.ObjectId(id)),
      };
    }

    if (filters?.applicableProducts?.length) {
      query.applicableProducts = {
        $in: filters.applicableProducts.map((id) => new Types.ObjectId(id)),
      };
    }

    if (filters?.isActive !== undefined) {
      query.isActive = filters.isActive;
    }

    if (filters?.validFrom || filters?.validTo) {
      query.validFrom = {};
      if (filters.validFrom) {
        query.validFrom.$gte = filters.validFrom;
      }
      if (filters.validTo) {
        query.validFrom.$lte = filters.validTo;
      }
    }

    const page = pagination && pagination.page && +pagination.page > 0 ? +pagination.page : 1;
    const perpage =
      pagination && pagination.perpage && +pagination.perpage > 0 ? +pagination.perpage : 10;
    const skip = (page - 1) * perpage;

    const [coupons, totalRecords] = await Promise.all([
      this.couponModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(perpage).exec(),
      this.couponModel.countDocuments(query),
    ]);

    if (coupons.length === 0) {
      return {
        records: [],
        pagination: {
          totalRecords: 0,
          page,
          limit: perpage,
          totalPages: 1,
        },
      };
    }

    // Calculate real-time usage count for each coupon
    const couponsWithUsageCount = await Promise.all(
      coupons.map(async (coupon) => {
        // Count successful usages from usage history
        const usageCount = await this.usageHistoryModel.countDocuments({
          couponId: coupon._id,
          status: { $in: ['applied', 'pending'] }, // Count both applied and pending as valid usage
        });

        // Update the coupon object with real-time usage count
        const couponObj = coupon.toObject();
        couponObj.usageCount = usageCount;

        return couponObj;
      })
    );

    return {
      records: couponsWithUsageCount as any,
      pagination: {
        totalRecords,
        page,
        limit: perpage,
        totalPages: Math.ceil(totalRecords / perpage) || 1,
      },
    };
  }

  async findOne(id: string): Promise<Coupon> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid coupon ID');
    }

    const coupon = await this.couponModel.findById(id).exec();

    if (!coupon) {
      throw new NotFoundException('Coupon not found');
    }

    // Calculate real-time usage count
    const usageCount = await this.usageHistoryModel.countDocuments({
      couponId: coupon._id,
      status: { $in: ['applied', 'pending'] }, // Count both applied and pending as valid usage
    });

    // Update the coupon object with real-time usage count
    const couponObj = coupon.toObject();
    couponObj.usageCount = usageCount;

    return couponObj as any;
  }

  /**
   * Toggle coupon active status
   */
  async toggleActiveStatus(id: string): Promise<Coupon> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid coupon ID');
    }

    const coupon = await this.couponModel.findById(id);
    if (!coupon) {
      throw new NotFoundException('Coupon not found');
    }

    // Toggle the isActive status
    const updatedCoupon = await this.couponModel.findByIdAndUpdate(
      id,
      { $set: { isActive: !coupon.isActive } },
      { new: true }
    );

    if (!updatedCoupon) {
      throw new NotFoundException('Coupon not found after update');
    }

    // Calculate real-time usage count
    const usageCount = await this.usageHistoryModel.countDocuments({
      couponId: updatedCoupon._id,
      status: { $in: ['applied', 'pending'] },
    });

    const couponObj = updatedCoupon.toObject();
    couponObj.usageCount = usageCount;

    return couponObj as any;
  }

  async findByCode(code: string): Promise<Coupon> {
    const coupon = await this.couponModel
      .findOne({
        code: code.toUpperCase(),
      })
      .exec();

    if (!coupon) {
      throw new NotFoundException('Coupon not found');
    }

    return coupon;
  }

  async update(id: string, updateCouponDto: UpdateCouponDto): Promise<Coupon> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid coupon ID');
    }

    const existingCoupon = await this.couponModel.findById(id);
    if (!existingCoupon) {
      throw new NotFoundException('Coupon not found');
    }

    // If updating code, check for duplicates
    if (updateCouponDto.code && updateCouponDto.code !== existingCoupon.code) {
      const duplicateCoupon = await this.couponModel.findOne({
        code: updateCouponDto.code.toUpperCase(),
        _id: { $ne: id },
      });

      if (duplicateCoupon) {
        throw new ConflictException('Coupon code already exists');
      }
    }

    // Validate date range if both dates are provided
    if (updateCouponDto.validFrom && updateCouponDto.validTo) {
      const validFrom = new Date(updateCouponDto.validFrom);
      const validTo = new Date(updateCouponDto.validTo);

      if (validTo <= validFrom) {
        throw new BadRequestException('Valid to date must be after valid from date');
      }
    }

    const updateData: any = { ...updateCouponDto };

    if (updateCouponDto.code) {
      updateData.code = updateCouponDto.code.toUpperCase();
    }

    if (updateCouponDto.validFrom) {
      updateData.validFrom = new Date(updateCouponDto.validFrom);
    }

    if (updateCouponDto.validTo) {
      updateData.validTo = new Date(updateCouponDto.validTo);
    }

    if (updateCouponDto.applicableProducts) {
      updateData.applicableProducts = updateCouponDto.applicableProducts.map(
        (id) => new Types.ObjectId(id)
      );
    }

    if (updateCouponDto.applicableVendors) {
      updateData.applicableVendors = updateCouponDto.applicableVendors.map(
        (id) => new Types.ObjectId(id)
      );
    }

    if (updateCouponDto.applicableUsers) {
      updateData.applicableUsers = updateCouponDto.applicableUsers.map(
        (id) => new Types.ObjectId(id)
      );
    }

    if (updateCouponDto.bogoConfig) {
      updateData.bogoConfig = {
        ...updateCouponDto.bogoConfig,
        applicableProducts:
          updateCouponDto.bogoConfig.applicableProducts?.map((id) => new Types.ObjectId(id)) || [],
      };
    }

    const updatedCoupon = await this.couponModel
      .findByIdAndUpdate(id, updateData, { new: true })
      .exec();

    return updatedCoupon!;
  }

  async remove(id: string): Promise<Coupon> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid coupon ID');
    }

    const coupon = await this.couponModel
      .findByIdAndUpdate(id, { isActive: false }, { new: true })
      .exec();

    if (!coupon) {
      throw new NotFoundException('Coupon not found');
    }

    return coupon;
  }

  async deleteCoupon(id: string): Promise<{ message: string }> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid coupon ID');
    }

    const deleted = await this.couponModel.findByIdAndDelete(id).exec();

    if (!deleted) {
      throw new NotFoundException('Coupon not found');
    }

    return { message: 'Coupon deleted successfully' };
  }

  async getVendorsAndProducts(): Promise<{
    vendors: Array<{ _id: string; title: string; arabicTitle: string }>;
    products: Array<{ _id: string; title: string; arabicTitle: string }>;
  }> {
    // Import models dynamically to avoid circular dependencies
    const vendorModel = this.couponModel.db.model('Vendor');
    const productModel = this.couponModel.db.model('Product');

    const [vendors, products] = await Promise.all([
      vendorModel.find({ status: 'active' }, '_id title arabicTitle').exec(),
      productModel
        .find({ isActive: true, productStatus: 'active' }, '_id title arabicTitle')
        .exec(),
    ]);

    return {
      vendors: vendors.map((vendor) => ({
        _id: vendor._id.toString(),
        title: vendor.title,
        arabicTitle: vendor.arabicTitle,
      })),
      products: products.map((product) => ({
        _id: product._id.toString(),
        title: product.title,
        arabicTitle: product.arabicTitle || '',
      })),
    };
  }

  async applyCoupon(applyCouponDto: ApplyCouponDto): Promise<CouponApplicationResultDto> {
    try {
      const coupon = await this.findByCode(applyCouponDto.couponCode);

      // Validate basic coupon requirements (including minimum order value)
      const basicValidation = await this.validateBasicCouponRequirements(
        coupon,
        applyCouponDto.userId,
        applyCouponDto.cartSubtotal
      );

      if (!basicValidation.valid) {
        return basicValidation;
      }

      // Validate vendor and product restrictions
      const vendorProductValidation = this.validateVendorProductRestrictions(
        coupon,
        applyCouponDto.cartItems,
        applyCouponDto.cartSubtotal,
        applyCouponDto.shippingCost || 0
      );
      if (!vendorProductValidation.valid) {
        return vendorProductValidation;
      }

      // Build validation context
      const validationContext: UsageValidationContext = {
        userId: applyCouponDto.userId,
        couponCode: applyCouponDto.couponCode,
        ipAddress: applyCouponDto.ipAddress || undefined,
        userAgent: applyCouponDto.userAgent || undefined,
        sessionId: applyCouponDto.sessionId,
        cartValue: applyCouponDto.cartSubtotal,
        cartItems: applyCouponDto.cartItems.map((item) => ({
          productId: item.productId,
          vendorId: item.vendorId,
          categoryId: undefined, // This would be fetched from product service
          subcategoryId: undefined, // This would be fetched from product service
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: item.totalPrice,
        })),
        geoLocation: applyCouponDto.geoLocation,
        deviceFingerprint: applyCouponDto.deviceFingerprint,
        userTier: typeof applyCouponDto.userTier === 'string' ? applyCouponDto.userTier : undefined,
        isFirstOrder: applyCouponDto.isFirstOrder,
        accountAge: applyCouponDto.accountAge,
        previousOrderCount: applyCouponDto.previousOrderCount,
      };

      // Comprehensive validation with fraud detection
      const validation = await this.validationUtils.validateUserCouponUsage(validationContext);

      if (!validation.isValid) {
        return {
          valid: false,
          discountAmount: 0,
          newTotal: applyCouponDto.cartSubtotal + (applyCouponDto.shippingCost || 0),
          message: validation.reason || 'Coupon validation failed',
          fraudRisk: validation.riskLevel,
          fraudScore: validation.fraudScore,
          fraudWarnings: validation.fraudWarnings,
          requiresReview: validation.fraudScore >= 60,
          remainingUsage: validation.remainingUsage,
          nextAllowedUsage: validation.nextAllowedUsage,
        };
      }

      // Check category eligibility
      const categoryEligibility = await this.categoryUtils.isProductEligibleByCategories(
        coupon as CouponDocument,
        validationContext.cartItems
      );

      if (!categoryEligibility.isEligible) {
        return {
          valid: false,
          discountAmount: 0,
          newTotal: applyCouponDto.cartSubtotal + (applyCouponDto.shippingCost || 0),
          message: 'No items in cart are eligible for this coupon',
          ineligibleItems: categoryEligibility.ineligibleItems.map((item) => ({
            productId: item.productId,
            reason: 'Product not eligible based on category restrictions',
          })),
        };
      }

      // Type-specific validation and calculation
      const result = await this.applyCouponByType(coupon, applyCouponDto, categoryEligibility);

      if (result.valid) {
        // Read-only mode: do not persist usage history or update counters.
        // Only enrich the response with analytics from validation.
        result.fraudRisk = validation.riskLevel;
        result.fraudScore = validation.fraudScore;
        result.fraudWarnings = validation.fraudWarnings;
        result.requiresReview = validation.fraudScore >= 60;
        // Keep remaining usage insights, but do not persist anything
        result.remainingUsage = validation.remainingUsage;
        result.nextAllowedUsage = validation.nextAllowedUsage;

        // Add category-specific information
        if (categoryEligibility.categorySpecificDiscounts.length > 0) {
          result.categoryDiscounts = categoryEligibility.categorySpecificDiscounts.map(
            (discount) => ({
              categoryId: discount.categoryId,
              discountAmount: discount.calculatedDiscount,
              discountType: discount.discountType,
            })
          );
        }

        result.eligibleItems = categoryEligibility.eligibleItems.map((item) => ({
          productId: item.productId,
          discountAmount: result.discountAmount * (item.totalPrice / applyCouponDto.cartSubtotal),
        }));

        if (categoryEligibility.ineligibleItems.length > 0) {
          result.ineligibleItems = categoryEligibility.ineligibleItems.map((item) => ({
            productId: item.productId,
            reason: 'Product not eligible based on category restrictions',
          }));
        }
      }

      return result;
    } catch (error) {
      if (error instanceof NotFoundException) {
        return {
          valid: false,
          discountAmount: 0,
          newTotal: applyCouponDto.cartSubtotal + (applyCouponDto.shippingCost || 0),
          message: 'Coupon not found',
        };
      }
      throw error;
    }
  }

  private validateCouponTypeRequirements(dto: CreateCouponDto): void {
    switch (dto.type) {
      case CouponType.PERCENTAGE_DISCOUNT:
      case CouponType.FIXED_AMOUNT_DISCOUNT:
        if (!dto.discount || dto.discount <= 0) {
          throw new BadRequestException('Discount is required and must be greater than 0');
        }
        break;

      case CouponType.BOGO:
        if (!dto.bogoConfig) {
          throw new BadRequestException('BOGO configuration is required for BOGO coupons');
        }
        break;

      case CouponType.FREE_SHIPPING:
        // No specific validation needed
        break;

      case CouponType.PRODUCT_SPECIFIC_DISCOUNT:
        if (!dto.applicableProducts?.length) {
          throw new BadRequestException(
            'Applicable products are required for product-specific coupons'
          );
        }
        if (!dto.discount || dto.discount <= 0) {
          throw new BadRequestException('Discount is required and must be greater than 0');
        }
        break;

      case CouponType.VENDOR_SPECIFIC_DISCOUNT:
        if (!dto.applicableVendors?.length) {
          throw new BadRequestException(
            'Applicable vendors are required for vendor-specific coupons'
          );
        }
        if (!dto.discount || dto.discount <= 0) {
          throw new BadRequestException('Discount is required and must be greater than 0');
        }
        break;

      case CouponType.USER_SPECIFIC:
        if (!dto.applicableUsers?.length) {
          throw new BadRequestException('Applicable users are required for user-specific coupons');
        }
        break;
    }
  }

  private validateVendorProductRestrictions(
    coupon: Coupon,
    cartItems: CartItemDto[],
    cartSubtotal: number,
    shippingCost: number
  ): CouponApplicationResultDto {
    const hasVendorRestrictions = coupon.applicableVendors && coupon.applicableVendors.length > 0;
    const hasProductRestrictions = coupon.applicableProducts && coupon.applicableProducts.length > 0;

    // Case 0: No vendor or product restrictions - applicable to all products and vendors
    if (!hasVendorRestrictions && !hasProductRestrictions) {
      return {
        valid: true,
        discountAmount: 0,
        newTotal: cartSubtotal + shippingCost,
        message: 'Coupon is applicable to all products and vendors',
      };
    }

    // Case 1: Vendors specified but products empty - apply to all products from those vendors
    if (hasVendorRestrictions && !hasProductRestrictions) {
      const hasEligibleVendor = cartItems.some((item) =>
        coupon.applicableVendors!.some((vendorId) => vendorId.toString() === item.vendorId)
      );

      if (!hasEligibleVendor) {
        return {
          valid: false,
          discountAmount: 0,
          newTotal: cartSubtotal + shippingCost,
          message: 'This coupon is only applicable to specific vendors. No eligible vendor products found in your cart.',
          ineligibleItems: cartItems.map((item) => ({
            productId: item.productId,
            reason: `Product vendor is not eligible for this coupon`,
          })),
        };
      }
    }

    // Case 2: Both vendors and products specified - products must be from specified vendors AND in specified products list
    if (hasVendorRestrictions && hasProductRestrictions) {
      const hasEligibleItem = cartItems.some((item) => {
        const isFromEligibleVendor = coupon.applicableVendors!.some(
          (vendorId) => vendorId.toString() === item.vendorId
        );
        const isEligibleProduct = coupon.applicableProducts!.some(
          (productId) => productId.toString() === item.productId
        );
        return isFromEligibleVendor && isEligibleProduct;
      });

      if (!hasEligibleItem) {
        return {
          valid: false,
          discountAmount: 0,
          newTotal: cartSubtotal + shippingCost,
          message: 'This coupon is only applicable to specific products from specific vendors. No eligible products found in your cart.',
          ineligibleItems: cartItems.map((item) => {
            const isFromEligibleVendor = coupon.applicableVendors!.some(
              (vendorId) => vendorId.toString() === item.vendorId
            );
            const isEligibleProduct = coupon.applicableProducts!.some(
              (productId) => productId.toString() === item.productId
            );
            let reason = 'Product';
            if (!isFromEligibleVendor && !isEligibleProduct) {
              reason = 'Product vendor and product are not eligible for this coupon';
            } else if (!isFromEligibleVendor) {
              reason = 'Product vendor is not eligible for this coupon';
            } else if (!isEligibleProduct) {
              reason = 'Product is not eligible for this coupon';
            }
            return {
              productId: item.productId,
              reason,
            };
          }),
        };
      }
    }

    // Case 3: Only products specified (no vendor restrictions) - check products only
    if (!hasVendorRestrictions && hasProductRestrictions) {
      const hasEligibleProduct = cartItems.some((item) =>
        coupon.applicableProducts!.some((productId) => productId.toString() === item.productId)
      );

      if (!hasEligibleProduct) {
        return {
          valid: false,
          discountAmount: 0,
          newTotal: cartSubtotal + shippingCost,
          message: 'This coupon is only applicable to specific products. No eligible products found in your cart.',
          ineligibleItems: cartItems.map((item) => ({
            productId: item.productId,
            reason: `Product is not eligible for this coupon`,
          })),
        };
      }
    }

    return {
      valid: true,
      discountAmount: 0,
      newTotal: cartSubtotal + shippingCost,
      message: 'Vendor and product restrictions validated',
    };
  }

  private async validateBasicCouponRequirements(
    coupon: Coupon,
    userId: string,
    cartSubtotal: number
  ): Promise<CouponApplicationResultDto> {
    // Check if coupon is active
    if (!coupon.isActive) {
      return {
        valid: false,
        discountAmount: 0,
        newTotal: cartSubtotal,
        message: 'Coupon is not active',
      };
    }

    // Check date range
    const now = new Date();
    if (now < coupon.validFrom || now > coupon.validTo) {
      return {
        valid: false,
        discountAmount: 0,
        newTotal: cartSubtotal,
        message: 'Coupon is not valid for current date',
      };
    }

    // Check global usage limit
    if (coupon.maxUsage && coupon.usageCount >= coupon.maxUsage) {
      throw new CouponUsageLimitExceededException('Coupon usage limit exceeded', {
        couponCode: coupon.code,
        maxUsage: coupon.maxUsage,
        currentUsage: coupon.usageCount,
        limitType: 'global',
      });
    }

    // Check per-user limit
    if (coupon.perUserLimit) {
      const userUsage = await this.couponUsageModel.findOne({
        couponId: (coupon as any)._id,
        userId: new Types.ObjectId(userId),
      });

      if (userUsage && userUsage.usageCount >= coupon.perUserLimit) {
        throw new CouponUsageLimitExceededException(
          'Personal usage limit exceeded for this coupon',
          {
            couponCode: coupon.code,
            perUserLimit: coupon.perUserLimit,
            currentUserUsage: userUsage.usageCount,
            userId: userId,
            limitType: 'per-user',
          }
        );
      }
    }

    // Check minimum order value
    if (cartSubtotal < coupon.minOrderValue) {
      return {
        valid: false,
        discountAmount: 0,
        newTotal: cartSubtotal,
        message: `Minimum order value of ${coupon.minOrderValue} required`,
      };
    }

    // Check user-specific restrictions
    if (coupon.applicableUsers.length > 0) {
      const isUserEligible = coupon.applicableUsers.some((id) => id.toString() === userId);

      if (!isUserEligible) {
        return {
          valid: false,
          discountAmount: 0,
          newTotal: cartSubtotal,
          message: 'You are not eligible for this coupon',
        };
      }
    }

    return {
      valid: true,
      discountAmount: 0,
      newTotal: cartSubtotal,
      message: 'Basic validation passed',
    };
  }

  private async applyCouponByType(
    coupon: Coupon,
    applyCouponDto: ApplyCouponDto,
    categoryEligibility?: CategoryEligibilityResult
  ): Promise<CouponApplicationResultDto> {
    const cartSubtotal = categoryEligibility?.totalEligibleAmount || applyCouponDto.cartSubtotal;
    const shippingCost = applyCouponDto.shippingCost || 0;

    switch (coupon.type) {
      case CouponType.PERCENTAGE_DISCOUNT:
        return await this.applyPercentageDiscount(
          coupon,
          cartSubtotal,
          shippingCost,
          categoryEligibility
        );

      case CouponType.FIXED_AMOUNT_DISCOUNT:
        return this.applyFixedAmountDiscount(
          coupon,
          cartSubtotal,
          shippingCost,
          categoryEligibility
        );

      case CouponType.FREE_SHIPPING:
        return this.applyFreeShipping(coupon, cartSubtotal, shippingCost);

      case CouponType.BOGO:
        return this.applyBOGO(coupon, applyCouponDto.cartItems, cartSubtotal, shippingCost);

      case CouponType.PRODUCT_SPECIFIC_DISCOUNT:
        return this.applyProductSpecificDiscount(
          coupon,
          applyCouponDto.cartItems,
          cartSubtotal,
          shippingCost
        );

      case CouponType.VENDOR_SPECIFIC_DISCOUNT:
        return this.applyVendorSpecificDiscount(
          coupon,
          applyCouponDto.cartItems,
          cartSubtotal,
          shippingCost
        );

      case CouponType.FIRST_ORDER_ONLY:
        return this.applyFirstOrderDiscount(
          coupon,
          applyCouponDto.userId,
          cartSubtotal,
          shippingCost
        );

      default:
        return {
          valid: false,
          discountAmount: 0,
          newTotal: cartSubtotal + shippingCost,
          message: `Coupon type ${coupon.type} is not supported`,
        };
    }
  }

  private async applyPercentageDiscount(
    coupon: Coupon,
    cartSubtotal: number,
    shippingCost: number,
    categoryEligibility?: CategoryEligibilityResult
  ): Promise<CouponApplicationResultDto> {
    if (!coupon.discount) {
      return {
        valid: false,
        discountAmount: 0,
        newTotal: cartSubtotal + shippingCost,
        message: 'Discount not specified',
      };
    }

    let discountAmount: number;

    // Apply category-specific discounts if available
    if (categoryEligibility?.categorySpecificDiscounts.length) {
      const categoryDiscountResult = await this.categoryUtils.calculateCategoryDiscount(
        coupon as CouponDocument,
        categoryEligibility,
        0 // Base discount will be calculated here
      );
      discountAmount = (categoryDiscountResult as any).totalDiscount;
    } else {
      // Apply standard percentage discount
      discountAmount = (cartSubtotal * coupon.discount) / 100;
    }

    return {
      valid: true,
      discountAmount: Math.round(discountAmount * 100) / 100, // Round to 2 decimal places
      newTotal: Math.max(0, cartSubtotal - discountAmount + shippingCost),
      message: `${coupon.discount}% discount applied`,
      appliedOnAmount: cartSubtotal,
    };
  }

  private applyFixedAmountDiscount(
    coupon: Coupon,
    cartSubtotal: number,
    shippingCost: number,
    categoryEligibility?: CategoryEligibilityResult
  ): CouponApplicationResultDto {
    if (!coupon.discount) {
      return {
        valid: false,
        discountAmount: 0,
        newTotal: cartSubtotal + shippingCost,
        message: 'Discount not specified',
      };
    }

    let discountAmount = coupon.discount;

    // If there are category restrictions, apply proportional discount
    if (categoryEligibility && categoryEligibility.totalEligibleAmount < cartSubtotal) {
      const eligibilityRatio = categoryEligibility.totalEligibleAmount / cartSubtotal;
      discountAmount = discountAmount * eligibilityRatio;
    }

    // Ensure discount doesn't exceed cart value
    discountAmount = Math.min(discountAmount, cartSubtotal);

    return {
      valid: true,
      discountAmount: Math.round(discountAmount * 100) / 100,
      newTotal: Math.max(0, cartSubtotal - discountAmount + shippingCost),
      message: `Fixed discount of ${discountAmount} applied`,
      appliedOnAmount:
        categoryEligibility && categoryEligibility.totalEligibleAmount < cartSubtotal
          ? categoryEligibility.totalEligibleAmount
          : cartSubtotal,
    };
  }

  private applyFreeShipping(
    coupon: Coupon,
    cartSubtotal: number,
    shippingCost: number
  ): CouponApplicationResultDto {
    if (coupon.freeShippingThreshold && cartSubtotal < coupon.freeShippingThreshold) {
      return {
        valid: false,
        discountAmount: 0,
        newTotal: cartSubtotal + shippingCost,
        message: `Minimum order of ${coupon.freeShippingThreshold} required for free shipping`,
      };
    }

    return {
      valid: true,
      discountAmount: shippingCost,
      newTotal: cartSubtotal,
      message: 'Free shipping applied',
      freeShipping: true,
      appliedOnAmount: shippingCost,
    };
  }

  private applyBOGO(
    coupon: Coupon,
    cartItems: CartItemDto[],
    cartSubtotal: number,
    shippingCost: number
  ): CouponApplicationResultDto {
    if (!coupon.bogoConfig) {
      return {
        valid: false,
        discountAmount: 0,
        newTotal: cartSubtotal + shippingCost,
        message: 'BOGO configuration missing',
      };
    }

    const { buyQuantity, getQuantity, applicableProducts } = coupon.bogoConfig;
    let totalDiscount = 0;
    const bogoItems: any[] = [];

    // Filter applicable items
    const eligibleItems = cartItems.filter(
      (item) =>
        applicableProducts?.length === 0 ||
        applicableProducts?.some((id) => id.toString() === item.productId)
    );

    for (const item of eligibleItems) {
      const eligibleSets = Math.floor(item.quantity / buyQuantity);
      const freeItems = eligibleSets * getQuantity;

      if (freeItems > 0) {
        const itemDiscount = freeItems * item.unitPrice;
        totalDiscount += itemDiscount;

        bogoItems.push({
          productId: item.productId,
          quantity: freeItems,
          unitPrice: item.unitPrice,
        });
      }
    }

    if (totalDiscount === 0) {
      return {
        valid: false,
        discountAmount: 0,
        newTotal: cartSubtotal + shippingCost,
        message: `Buy ${buyQuantity} get ${getQuantity} free - no eligible items found`,
      };
    }

    return {
      valid: true,
      discountAmount: Math.round(totalDiscount * 100) / 100,
      newTotal: Math.round((cartSubtotal - totalDiscount + shippingCost) * 100) / 100,
      message: `BOGO applied: Buy ${buyQuantity} get ${getQuantity} free`,
      bogoItems,
      appliedOnAmount: eligibleItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
    };
  }

  private applyProductSpecificDiscount(
    coupon: Coupon,
    cartItems: CartItemDto[],
    cartSubtotal: number,
    shippingCost: number
  ): CouponApplicationResultDto {
    const eligibleItems = cartItems.filter((item) =>
      coupon.applicableProducts.some((id) => id.toString() === item.productId)
    );

    if (eligibleItems.length === 0) {
      return {
        valid: false,
        discountAmount: 0,
        newTotal: cartSubtotal + shippingCost,
        message: 'No eligible products in cart for this coupon',
      };
    }

    const eligibleTotal = eligibleItems.reduce((sum, item) => sum + item.totalPrice, 0);

    let discountAmount: number;
    if (coupon.type === CouponType.PERCENTAGE_DISCOUNT) {
      discountAmount = eligibleTotal * (coupon.discount! / 100);
    } else {
      discountAmount = Math.min(coupon.discount!, eligibleTotal);
    }

    const newTotal = cartSubtotal - discountAmount + shippingCost;

    return {
      valid: true,
      discountAmount: Math.round(discountAmount * 100) / 100,
      newTotal: Math.round(newTotal * 100) / 100,
      message: 'Product-specific discount applied',
      appliedOnAmount: eligibleTotal,
    };
  }

  private applyVendorSpecificDiscount(
    coupon: Coupon,
    cartItems: CartItemDto[],
    cartSubtotal: number,
    shippingCost: number
  ): CouponApplicationResultDto {
    const eligibleItems = cartItems.filter((item) =>
      coupon.applicableVendors.some((id) => id.toString() === item.vendorId)
    );

    if (eligibleItems.length === 0) {
      return {
        valid: false,
        discountAmount: 0,
        newTotal: cartSubtotal + shippingCost,
        message: 'No eligible vendor products in cart for this coupon',
      };
    }

    const eligibleTotal = eligibleItems.reduce((sum, item) => sum + item.totalPrice, 0);

    let discountAmount: number;
    if (coupon.type === CouponType.PERCENTAGE_DISCOUNT) {
      discountAmount = eligibleTotal * (coupon.discount! / 100);
    } else {
      discountAmount = Math.min(coupon.discount!, eligibleTotal);
    }

    const newTotal = cartSubtotal - discountAmount + shippingCost;

    return {
      valid: true,
      discountAmount: Math.round(discountAmount * 100) / 100,
      newTotal: Math.round(newTotal * 100) / 100,
      message: 'Vendor-specific discount applied',
      appliedOnAmount: eligibleTotal,
    };
  }

  private async applyFirstOrderDiscount(
    coupon: Coupon,
    userId: string,
    cartSubtotal: number,
    shippingCost: number
  ): Promise<CouponApplicationResultDto> {
    // Check if user has used any coupon before (indicating they've placed orders)
    const previousUsage = await this.couponUsageModel.findOne({
      userId: new Types.ObjectId(userId),
    });

    if (previousUsage) {
      return {
        valid: false,
        discountAmount: 0,
        newTotal: cartSubtotal + shippingCost,
        message: 'This coupon is only valid for first-time customers',
      };
    }

    // Apply the discount (assuming it's a percentage or fixed amount)
    if (coupon.discount) {
      return this.applyPercentageDiscount(coupon, cartSubtotal, shippingCost);
    } else {
      return this.applyFixedAmountDiscount(coupon, cartSubtotal, shippingCost);
    }
  }

  private async trackCouponUsage(
    coupon: Coupon,
    userId: string,
    discountAmount: number
  ): Promise<void> {
    // Update global usage count
    await this.couponModel.findByIdAndUpdate((coupon as any)._id, { $inc: { usageCount: 1 } });

    // Update user-specific usage
    await this.couponUsageModel.findOneAndUpdate(
      {
        couponId: (coupon as any)._id,
        userId: new Types.ObjectId(userId),
      },
      {
        $inc: {
          usageCount: 1,
          totalDiscountAmount: discountAmount,
        },
        $set: {
          couponCode: coupon.code,
          lastUsedAt: new Date(),
        },
      },
      { upsert: true }
    );
  }

  async getUserCouponUsage(userId: string, couponId?: string): Promise<CouponUsage[]> {
    const query: any = { userId: new Types.ObjectId(userId) };

    if (couponId) {
      query.couponId = new Types.ObjectId(couponId);
    }

    return this.couponUsageModel.find(query).populate('couponId').sort({ lastUsedAt: -1 }).exec();
  }

  // === ENHANCED USAGE HISTORY METHODS ===

  /**
   * Create comprehensive usage history record
   */
  async createUsageHistory(data: CreateUsageHistoryDto): Promise<CouponUsageHistoryDocument> {
    // Validate data before creating
    const validation = this.validationUtils.validateUsageHistoryData(data);
    if (!validation.isValid) {
      throw new BadRequestException(
        `Usage history validation failed: ${validation.errors.join(', ')}`
      );
    }

    // Calculate fraud score if not provided
    const fraudAnalysis = await this.validationUtils.performBasicFraudCheck({
      userId: data.userId,
      couponCode: data.couponCode,
      ipAddress: data.ipAddress,
      userAgent: data.userAgent,
      sessionId: data.sessionId,
      cartValue: data.originalAmount,
      cartItems: [], // Would need to be passed from the calling method
      geoLocation: data.geoLocation,
      deviceFingerprint: data.deviceFingerprint,
    });

    (data as any).fraudScore = fraudAnalysis.score;

    const usageHistory = new this.usageHistoryModel({
      ...data,
      couponId: new Types.ObjectId(data.couponId),
      userId: new Types.ObjectId(data.userId),
      orderId: data.orderId ? new Types.ObjectId(data.orderId) : undefined,
      appliedCategories: data.appliedCategories?.map((id) => new Types.ObjectId(id)) || [],
      appliedVendors: data.appliedVendors?.map((id) => new Types.ObjectId(id)) || [],
    });

    return usageHistory.save();
  }

  /**
   * Update usage status (for order completion, refunds, etc.)
   */
  async updateUsageStatus(data: UpdateUsageStatusDto): Promise<CouponUsageHistoryDocument> {
    const usageHistory = await this.usageHistoryModel.findById(data.id);
    if (!usageHistory) {
      throw new NotFoundException('Usage history record not found');
    }

    const updateData: any = {
      status: data.status,
      lastModifiedAt: new Date(),
      lastModifiedBy: data.processedBy ? new Types.ObjectId(data.processedBy) : undefined,
    };

    if (data.orderId) {
      updateData.orderId = new Types.ObjectId(data.orderId);
    }

    if (data.checkoutCompletedAt) {
      updateData.checkoutCompletedAt = data.checkoutCompletedAt;
    }

    if (data.timeToCheckoutSeconds) {
      updateData.timeToCheckoutSeconds = data.timeToCheckoutSeconds;
    }

    if (data.status === UsageStatus.REFUNDED) {
      updateData.refundedAt = data.refundedAt || new Date();
      updateData.refundAmount = data.refundAmount;
      updateData.refundReason = data.refundReason;
    }

    if (data.notes) {
      updateData.notes = data.notes;
    }

    const updatedRecord = await this.usageHistoryModel
      .findByIdAndUpdate(data.id, { $set: updateData }, { new: true })
      .exec();

    if (!updatedRecord) {
      throw new NotFoundException('Usage history record not found');
    }

    return updatedRecord;
  }

  /**
   * Get usage history with advanced filtering
   */
  async getUsageHistory(filters: UsageHistoryFilters): Promise<{
    records: CouponUsageHistoryDocument[];
    total: number;
    page: number;
    limit: number;
  }> {
    const query: any = {};

    // Build query based on filters
    if (filters.couponCode) {
      query.couponCode = filters.couponCode.toUpperCase();
    }

    if (filters.couponId) {
      query.couponId = new Types.ObjectId(filters.couponId);
    }

    if (filters.userId) {
      query.userId = new Types.ObjectId(filters.userId);
    }

    if (filters.orderId) {
      query.orderId = new Types.ObjectId(filters.orderId);
    }

    if (filters.status) {
      if (Array.isArray(filters.status)) {
        query.status = { $in: filters.status };
      } else {
        query.status = filters.status;
      }
    }

    if (filters.fraudRisk) {
      if (Array.isArray(filters.fraudRisk)) {
        query.fraudRisk = { $in: filters.fraudRisk };
      } else {
        query.fraudRisk = filters.fraudRisk;
      }
    }

    if (filters.flaggedAsFraud !== undefined) {
      query.flaggedAsFraud = filters.flaggedAsFraud;
    }

    if (filters.ipAddress) {
      query.ipAddress = filters.ipAddress;
    }

    if (filters.affiliateCode) {
      query.affiliateCode = filters.affiliateCode;
    }

    if (filters.campaignTags?.length) {
      query.campaignTags = { $in: filters.campaignTags };
    }

    if (filters.appliedCategories?.length) {
      query.appliedCategories = {
        $in: filters.appliedCategories.map((id) => new Types.ObjectId(id)),
      };
    }

    if (filters.appliedVendors?.length) {
      query.appliedVendors = { $in: filters.appliedVendors.map((id) => new Types.ObjectId(id)) };
    }

    if (filters.minDiscountAmount !== undefined || filters.maxDiscountAmount !== undefined) {
      query.discountAmount = {};
      if (filters.minDiscountAmount !== undefined) {
        query.discountAmount.$gte = filters.minDiscountAmount;
      }
      if (filters.maxDiscountAmount !== undefined) {
        query.discountAmount.$lte = filters.maxDiscountAmount;
      }
    }

    if (filters.minFraudScore !== undefined || filters.maxFraudScore !== undefined) {
      query.fraudScore = {};
      if (filters.minFraudScore !== undefined) {
        query.fraudScore.$gte = filters.minFraudScore;
      }
      if (filters.maxFraudScore !== undefined) {
        query.fraudScore.$lte = filters.maxFraudScore;
      }
    }

    if (filters.dateFrom || filters.dateTo) {
      query.createdAt = {};
      if (filters.dateFrom) {
        query.createdAt.$gte = filters.dateFrom;
      }
      if (filters.dateTo) {
        query.createdAt.$lte = filters.dateTo;
      }
    }

    if (filters.geoLocation) {
      if (filters.geoLocation.country) {
        query['geoLocation.country'] = filters.geoLocation.country;
      }
      if (filters.geoLocation.region) {
        query['geoLocation.region'] = filters.geoLocation.region;
      }
      if (filters.geoLocation.city) {
        query['geoLocation.city'] = filters.geoLocation.city;
      }
    }

    if (filters.deviceType) {
      query['deviceFingerprint.deviceType'] = filters.deviceType;
    }

    // Pagination
    const page = filters.page || 1;
    const limit = filters.limit || 50;
    const skip = (page - 1) * limit;

    // Sorting
    const sortField = filters.sortBy || 'createdAt';
    const sortOrder = filters.sortOrder === 'asc' ? 1 : -1;
    const sort: Record<string, 1 | -1> = { [sortField]: sortOrder };

    // Execute query
    const [records, total] = await Promise.all([
      this.usageHistoryModel
        .find(query)
        .sort({ [sortField]: sortOrder } as any)
        .skip(skip)
        .limit(limit)
        .populate('couponId', 'code type discount')
        .populate('userId', 'email')
        .exec(),
      this.usageHistoryModel.countDocuments(query),
    ]);

    return {
      records,
      total,
      page,
      limit,
    };
  }

  /**
   * Get usage analytics and metrics
   */
  async getUsageMetrics(filters?: UsageHistoryFilters): Promise<UsageMetrics> {
    const query: any = {};

    // Apply date filters if provided
    if (filters?.dateFrom || filters?.dateTo) {
      query.createdAt = {};
      if (filters.dateFrom) {
        query.createdAt.$gte = filters.dateFrom;
      }
      if (filters.dateTo) {
        query.createdAt.$lte = filters.dateTo;
      }
    }

    // Apply other filters
    if (filters?.couponCode) {
      query.couponCode = filters.couponCode.toUpperCase();
    }

    if (filters?.status) {
      if (Array.isArray(filters.status)) {
        query.status = { $in: filters.status };
      } else {
        query.status = filters.status;
      }
    }

    const [basicMetrics, topCoupons, geographicData, deviceData, timeData] = await Promise.all([
      // Basic metrics aggregation
      this.usageHistoryModel.aggregate([
        { $match: query },
        {
          $group: {
            _id: null,
            totalUsage: { $sum: 1 },
            successfulUsage: {
              $sum: { $cond: [{ $eq: ['$status', UsageStatus.APPLIED] }, 1, 0] },
            },
            fraudulentUsage: {
              $sum: { $cond: ['$flaggedAsFraud', 1, 0] },
            },
            refundedUsage: {
              $sum: { $cond: [{ $eq: ['$status', UsageStatus.REFUNDED] }, 1, 0] },
            },
            totalDiscountGiven: { $sum: '$discountAmount' },
            uniqueUsers: { $addToSet: '$userId' },
            avgFraudScore: { $avg: '$fraudScore' },
          },
        },
      ]),

      // Top performing coupons
      this.usageHistoryModel.aggregate([
        { $match: query },
        {
          $group: {
            _id: '$couponCode',
            totalUsage: { $sum: 1 },
            successfulUsage: {
              $sum: { $cond: [{ $eq: ['$status', UsageStatus.APPLIED] }, 1, 0] },
            },
            totalDiscount: { $sum: '$discountAmount' },
            uniqueUsers: { $addToSet: '$userId' },
            fraudCount: { $sum: { $cond: ['$flaggedAsFraud', 1, 0] } },
            refundCount: { $sum: { $cond: [{ $eq: ['$status', UsageStatus.REFUNDED] }, 1, 0] } },
          },
        },
        { $sort: { totalUsage: -1 } },
        { $limit: 10 },
      ]),

      // Geographic distribution
      this.usageHistoryModel.aggregate([
        { $match: { ...query, 'geoLocation.country': { $exists: true } } },
        {
          $group: {
            _id: '$geoLocation.country',
            usageCount: { $sum: 1 },
            uniqueUsers: { $addToSet: '$userId' },
            totalDiscount: { $sum: '$discountAmount' },
            fraudCount: { $sum: { $cond: ['$flaggedAsFraud', 1, 0] } },
          },
        },
        { $sort: { usageCount: -1 } },
        { $limit: 20 },
      ]),

      // Device distribution
      this.usageHistoryModel.aggregate([
        { $match: { ...query, 'deviceFingerprint.deviceType': { $exists: true } } },
        {
          $group: {
            _id: '$deviceFingerprint.deviceType',
            usageCount: { $sum: 1 },
            uniqueUsers: { $addToSet: '$userId' },
            fraudCount: { $sum: { $cond: ['$flaggedAsFraud', 1, 0] } },
          },
        },
        { $sort: { usageCount: -1 } },
      ]),

      // Time distribution
      this.usageHistoryModel.aggregate([
        { $match: query },
        {
          $group: {
            _id: {
              hour: { $hour: '$createdAt' },
              dayOfWeek: { $dayOfWeek: '$createdAt' },
            },
            usageCount: { $sum: 1 },
            averageDiscount: { $avg: '$discountAmount' },
            fraudCount: { $sum: { $cond: ['$flaggedAsFraud', 1, 0] } },
          },
        },
        { $sort: { '_id.hour': 1, '_id.dayOfWeek': 1 } },
      ]),
    ]);

    const basic = basicMetrics[0] || {
      totalUsage: 0,
      successfulUsage: 0,
      fraudulentUsage: 0,
      refundedUsage: 0,
      totalDiscountGiven: 0,
      uniqueUsers: [],
      avgFraudScore: 0,
    };

    return {
      totalUsage: basic.totalUsage,
      successfulUsage: basic.successfulUsage,
      fraudulentUsage: basic.fraudulentUsage,
      refundedUsage: basic.refundedUsage,
      totalDiscountGiven: basic.totalDiscountGiven,
      averageDiscountPerUsage:
        basic.totalUsage > 0 ? basic.totalDiscountGiven / basic.totalUsage : 0,
      uniqueUsers: basic.uniqueUsers.length,
      averageUsagePerUser:
        basic.uniqueUsers.length > 0 ? basic.totalUsage / basic.uniqueUsers.length : 0,
      fraudRate: basic.totalUsage > 0 ? (basic.fraudulentUsage / basic.totalUsage) * 100 : 0,
      refundRate: basic.totalUsage > 0 ? (basic.refundedUsage / basic.totalUsage) * 100 : 0,
      conversionRate: basic.totalUsage > 0 ? (basic.successfulUsage / basic.totalUsage) * 100 : 0,
      topPerformingCoupons: topCoupons.map((coupon) => ({
        couponCode: coupon._id,
        couponId: '', // Would need to be looked up
        totalUsage: coupon.totalUsage,
        successfulUsage: coupon.successfulUsage,
        totalDiscount: coupon.totalDiscount,
        averageDiscount: coupon.totalUsage > 0 ? coupon.totalDiscount / coupon.totalUsage : 0,
        uniqueUsers: coupon.uniqueUsers.length,
        fraudCount: coupon.fraudCount,
        refundCount: coupon.refundCount,
        conversionRate:
          coupon.totalUsage > 0 ? (coupon.successfulUsage / coupon.totalUsage) * 100 : 0,
      })),
      geographicDistribution: geographicData.map((geo) => ({
        country: geo._id,
        usageCount: geo.usageCount,
        uniqueUsers: geo.uniqueUsers.length,
        totalDiscount: geo.totalDiscount,
        fraudCount: geo.fraudCount,
      })),
      deviceDistribution: deviceData.map((device) => ({
        deviceType: device._id,
        usageCount: device.usageCount,
        uniqueUsers: device.uniqueUsers.length,
        fraudCount: device.fraudCount,
      })),
      timeDistribution: timeData.map((time) => ({
        hour: time._id.hour,
        dayOfWeek: time._id.dayOfWeek,
        usageCount: time.usageCount,
        averageDiscount: time.averageDiscount,
        fraudCount: time.fraudCount,
      })),
    };
  }

  /**
   * Analyze suspicious usage patterns
   */
  async analyzeUsagePatterns(timeframe?: Date): Promise<any> {
    return this.validationUtils.analyzeUsagePatterns(timeframe);
  }

  /**
   * Flag usage record as fraudulent
   */
  async flagAsFraud(
    usageHistoryId: string,
    reason: string,
    reviewedBy?: string
  ): Promise<CouponUsageHistoryDocument> {
    const updateData: any = {
      flaggedAsFraud: true,
      fraudReason: reason,
      fraudReviewedAt: new Date(),
      lastModifiedAt: new Date(),
    };

    if (reviewedBy) {
      updateData.fraudReviewedBy = new Types.ObjectId(reviewedBy);
      updateData.lastModifiedBy = new Types.ObjectId(reviewedBy);
    }

    const updatedRecord = await this.usageHistoryModel
      .findByIdAndUpdate(usageHistoryId, { $set: updateData }, { new: true })
      .exec();

    if (!updatedRecord) {
      throw new NotFoundException('Usage history record not found');
    }

    return updatedRecord;
  }

  /**
   * Remove fraud flag from usage record
   */
  async unflagAsFraud(
    usageHistoryId: string,
    reviewedBy?: string
  ): Promise<CouponUsageHistoryDocument> {
    const updateData: any = {
      flaggedAsFraud: false,
      fraudReason: undefined,
      fraudReviewedAt: new Date(),
      lastModifiedAt: new Date(),
    };

    if (reviewedBy) {
      updateData.fraudReviewedBy = new Types.ObjectId(reviewedBy);
      updateData.lastModifiedBy = new Types.ObjectId(reviewedBy);
    }

    const updatedRecord = await this.usageHistoryModel
      .findByIdAndUpdate(usageHistoryId, { $set: updateData }, { new: true })
      .exec();

    if (!updatedRecord) {
      throw new NotFoundException('Usage history record not found');
    }

    return updatedRecord;
  }

  /**
   * Create a coupon from redemption points
   */
  async createRedemptionCoupon(
    createRedemptionDto: CreateRedemptionCouponDto,
    userId: string
  ): Promise<RedemptionCouponResponseDto> {
    const { productId, redemptionPoints } = createRedemptionDto;

    // Validate user points
    const userPoints = await this.userPointsModel.findOne({ userId });
    if (!userPoints) {
      throw new NotFoundException('User points record not found');
    }

    if (redemptionPoints > userPoints.totalPoints) {
      throw new BadRequestException('Insufficient points for redemption');
    }

    // Convert redemption points to currency (ratio: redemptionPoints/100)
    const conversionRate = 100; // 100 points = 1 KWD
    const currencyValue = redemptionPoints / conversionRate;
    // Get product price from productId
    const product = await this.productModel
      .findById(productId)
      .select('productPrice')
      .lean()
      .exec();

    const productPrice = product?.productPrice;
    // Generate unique coupon code
    const couponCode = `REDEEM${Date.now()}${Math.random()
      .toString(36)
      .substr(2, 4)
      .toUpperCase()}`;

    // Create coupon data
    const couponData = {
      code: couponCode,
      description: `Redemption coupon for ${redemptionPoints} points`,
      type: CouponType.FIXED_AMOUNT_DISCOUNT,
      // discount: currencyValue,
      discount: productPrice,
      userId: new Types.ObjectId(userId),
      applicableProducts: [new Types.ObjectId(productId)],
      applicableUsers: [new Types.ObjectId(userId)],
      minOrderValue: 0,
      maxUsage: 1, // One time use
      perUserLimit: 1, // One time use per user
      validFrom: new Date(), // Valid from today
      validTo: new Date('2099-12-31T23:59:59.999Z'), // Valid to infinity (far future date)
      isActive: true,
    };

    // Create the coupon
    const coupon = new this.couponModel(couponData);
    const savedCoupon = await coupon.save();

    // Update user points (deduct redeemed points)
    await this.userPointsModel.findOneAndUpdate(
      { userId },
      {
        $inc: {
          totalPoints: -redemptionPoints,
          totalRedeemed: redemptionPoints,
        },
      }
    );

    // Record transaction in user points history
    await this.userPointsHistoryModel.create({
      userId,
      type: 'redeemed',
      points: redemptionPoints,
      description: `Redeemed ${redemptionPoints} points for coupon ${couponCode}`,
    });

    return {
      success: true,
      message: 'Coupon created successfully from redemption points',
      coupon: {
        id: savedCoupon._id.toString(),
        code: savedCoupon.code,
        type: savedCoupon.type,
        discount: savedCoupon.discount!,
        applicableProducts: savedCoupon.applicableProducts.map((id) => id.toString()),
        applicableUsers: savedCoupon.applicableUsers.map((id) => id.toString()),
        validFrom: savedCoupon.validFrom,
        validTo: savedCoupon.validTo,
        isActive: savedCoupon.isActive,
      },
      redemption: {
        pointsRedeemed: redemptionPoints,
        currencyValue: currencyValue,
        conversionRate: conversionRate,
      },
    };
  }

  /**
   * Get coupons for a specific user with status information
   * Returns coupons created by the user or applicable to the user
   */
  async getUserCouponsWithStatus(
    userId: string,
    filters?: { page?: string; perpage?: string }
  ): Promise<UserCouponsResponseDto> {
    const page = filters && filters.page && +filters.page > 0 ? +filters.page : 1;
    const perpage = filters && filters.perpage && +filters.perpage > 0 ? +filters.perpage : 10;
    const skip = (page - 1) * perpage;

    // Build query to find coupons that are either:
    // 1. Created by the user (userId field)
    // 2. Applicable to the user (applicableUsers array contains userId)
    const query: any = {
      $or: [
        { userId: new Types.ObjectId(userId) },
        { applicableUsers: new Types.ObjectId(userId) },
      ],
    };

    // Get coupons with pagination
    const [coupons, totalRecords] = await Promise.all([
      this.couponModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(perpage).exec(),
      this.couponModel.countDocuments(query),
    ]);

    if (coupons.length === 0) {
      return {
        records: [],
        pagination: {
          totalRecords: 0,
          page,
          limit: perpage,
          totalPages: 1,
        },
      };
    }

    // Process each coupon to determine status
    const couponsWithStatus = await Promise.all(
      coupons.map(async (coupon) => {
        const statusInfo = await this.determineCouponStatus(coupon, userId);

        const couponObj = coupon.toObject();
        return {
          id: couponObj._id.toString(),
          code: couponObj.code,
          description: couponObj.description,
          type: couponObj.type,
          discount: couponObj.discount,
          applicableProducts: couponObj.applicableProducts.map((id) => id.toString()),
          applicableVendors: couponObj.applicableVendors.map((id) => id.toString()),
          applicableUsers: couponObj.applicableUsers.map((id) => id.toString()),
          minOrderValue: couponObj.minOrderValue,
          maxUsage: couponObj.maxUsage,
          usageCount: couponObj.usageCount,
          perUserLimit: couponObj.perUserLimit,
          validFrom: couponObj.validFrom,
          validTo: couponObj.validTo,
          isActive: couponObj.isActive,
          bogoConfig: couponObj.bogoConfig,
          freeShippingThreshold: couponObj.freeShippingThreshold,
          createdAt: new Date(),
          updatedAt: new Date(),
          status: statusInfo.status,
          userUsageCount: statusInfo.userUsageCount,
          userUsageLimit: statusInfo.userUsageLimit,
          isAvailableForUser: statusInfo.isAvailableForUser,
          unavailabilityReason: statusInfo.unavailabilityReason,
        } as UserCouponStatusDto;
      })
    );

    return {
      records: couponsWithStatus,
      pagination: {
        totalRecords,
        page,
        limit: perpage,
        totalPages: Math.ceil(totalRecords / perpage) || 1,
      },
    };
  }

  /**
   * Determine the status of a coupon for a specific user
   */
  private async determineCouponStatus(
    coupon: CouponDocument,
    userId: string
  ): Promise<{
    status: CouponStatus;
    userUsageCount: number;
    userUsageLimit: number;
    isAvailableForUser: boolean;
    unavailabilityReason?: string;
  }> {
    const now = new Date();
    const userObjectId = new Types.ObjectId(userId);

    // Check if coupon is expired
    if (now > coupon.validTo) {
      return {
        status: CouponStatus.EXPIRED,
        userUsageCount: 0,
        userUsageLimit: coupon.perUserLimit || coupon.maxUsage || 1,
        isAvailableForUser: false,
        unavailabilityReason: 'Coupon has expired',
      };
    }

    // Check if coupon is not yet valid
    if (now < coupon.validFrom) {
      return {
        status: CouponStatus.EXPIRED, // Treating as expired since it's not usable yet
        userUsageCount: 0,
        userUsageLimit: coupon.perUserLimit || coupon.maxUsage || 1,
        isAvailableForUser: false,
        unavailabilityReason: 'Coupon is not yet valid',
      };
    }

    // Check if coupon is inactive
    if (!coupon.isActive) {
      return {
        status: CouponStatus.EXPIRED, // Treating as expired since it's not usable
        userUsageCount: 0,
        userUsageLimit: coupon.perUserLimit || coupon.maxUsage || 1,
        isAvailableForUser: false,
        unavailabilityReason: 'Coupon is inactive',
      };
    }

    // Get user's usage count for this coupon
    const userUsage = await this.couponUsageModel.findOne({
      couponId: coupon._id,
      userId: userObjectId,
    });

    const userUsageCount = userUsage?.usageCount || 0;
    const userUsageLimit = coupon.perUserLimit || coupon.maxUsage || 1;

    // Check if user has reached their usage limit
    if (userUsageCount >= userUsageLimit) {
      return {
        status: CouponStatus.USED,
        userUsageCount,
        userUsageLimit,
        isAvailableForUser: false,
        unavailabilityReason: 'User has reached usage limit for this coupon',
      };
    }

    // Check if coupon has reached global usage limit
    const globalUsageCount = await this.usageHistoryModel.countDocuments({
      couponId: coupon._id,
      status: { $in: ['applied', 'pending'] },
    });

    if (coupon.maxUsage && globalUsageCount >= coupon.maxUsage) {
      return {
        status: CouponStatus.USED,
        userUsageCount,
        userUsageLimit,
        isAvailableForUser: false,
        unavailabilityReason: 'Coupon has reached global usage limit',
      };
    }

    // Check if user is eligible for this coupon
    if (coupon.applicableUsers.length > 0) {
      const isUserEligible = coupon.applicableUsers.some((id) => id.toString() === userId);
      if (!isUserEligible) {
        return {
          status: CouponStatus.EXPIRED, // Treating as expired since user is not eligible
          userUsageCount,
          userUsageLimit,
          isAvailableForUser: false,
          unavailabilityReason: 'User is not eligible for this coupon',
        };
      }
    }

    // Coupon is available for use
    return {
      status: CouponStatus.AVAILABLE,
      userUsageCount,
      userUsageLimit,
      isAvailableForUser: true,
    };
  }
}
