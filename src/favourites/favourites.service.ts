import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { Favourite } from './schemas/favourite.schema';
import { AddFavouriteDto } from './dto/add-favourite.dto';
import { ProductDocument } from '../products/schemas/product.schema';
import { VendorDocument } from '../vendors/schemas/vendor.schema';
import { Category } from '../categories/schemas/category.schema';
import { SubCategory } from '../subcategories/schemas/subcategory.schema';
import { PromotionDocument, DiscountType } from '../promotions/schemas/promotions.schema';

@Injectable()
export class FavouritesService {
  constructor(
    @InjectModel(Favourite.name) private readonly favouriteModel: Model<Favourite>,
    @InjectModel('products') private readonly productModel: Model<ProductDocument>,
    @InjectModel('vendors') private readonly vendorModel: Model<VendorDocument>,
    @InjectModel('categories') private readonly categoryModel: Model<Category>,
    @InjectModel('subcategories') private readonly subCategoryModel: Model<SubCategory>,
    @InjectModel('promotions') private readonly promotionModel: Model<PromotionDocument>
  ) {}

  async add(userId: string, dto: AddFavouriteDto) {
    // Check if product exists and has valid vendor
    const product = await this.productModel
      .findById(dto.productId)
      .populate('vendorId', 'status')
      .lean()
      .exec();

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // Check if vendor exists and is not pending
    if (!(product as any).vendorId) {
      throw new BadRequestException('Cannot add product to favourites: vendor not found');
    }

    if ((product as any).vendorId.status === 'pending') {
      throw new BadRequestException('Cannot add product to favourites: vendor status is pending');
    }

    try {
      const doc = await this.favouriteModel.create({
        userId: new Types.ObjectId(userId),
        productId: new Types.ObjectId(dto.productId),
      });
      return doc.toJSON();
    } catch (err: any) {
      if (err && err.code === 11000) {
        throw new BadRequestException('Product is already in favourites');
      }
      throw err;
    }
  }

  async remove(userId: string, productId: string) {
    const res = await this.favouriteModel.findOneAndDelete({
      userId: new Types.ObjectId(userId),
      productId: new Types.ObjectId(productId),
    });
    if (!res) throw new NotFoundException('Favourite not found');
    return { success: true } as const;
  }

  /**
   * Calculate discount for a product, mirroring ProductsService logic
   */
  private calculateDiscount(product: any, promotion: any) {
    let discountPrice = product.productPrice;
    let appliedDiscount = 0;
    let discountReason = '';

    if (promotion && promotion.isActive) {
      const now = new Date();
      const startDate = new Date(promotion.promotionStartAt);
      const endDate = new Date(promotion.promotionEndAt);

      if (now >= startDate && now <= endDate) {
        if (promotion.discountType === DiscountType.PERCENTAGE) {
          appliedDiscount = promotion.discountValue;
          discountPrice = product.productPrice * (1 - promotion.discountValue / 100);
          discountReason = `Active promotion: ${promotion.discountValue}% off`;
        } else if (promotion.discountType === 'fixed') {
          appliedDiscount = promotion.discountValue;
          discountPrice = Math.max(0, product.productPrice - promotion.discountValue);
          discountReason = `Active promotion: ${promotion.discountValue} ${product.currency} off`;
        }
      }
    }

    return {
      discountPrice: Math.round(discountPrice * 100) / 100,
      appliedDiscount,
      discountReason,
      savings: Math.round((product.productPrice - discountPrice) * 100) / 100,
    };
  }

  async list(userId: string, query?: any) {
    const filter: FilterQuery<Favourite> = { userId: new Types.ObjectId(userId) } as any;
    const page = query && query.page && +query.page > 0 ? +query.page : 1;
    const perpage = query && query.perpage && +query.perpage > 0 ? +query.perpage : 10;
    const skip = (page - 1) * perpage;

    // Get all favourites to count valid ones
    const allFavourites = await this.favouriteModel
      .find(filter)
      .sort({ createdAt: -1 })
      .lean({ virtuals: true })
      .exec();

    if (allFavourites.length === 0) {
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

    // Get all product IDs from all favourites
    const allProductIds = allFavourites.map((fav) => fav.productId);

    // Get all products with populated vendor data
    const allProducts = (await this.productModel
      .find({ _id: { $in: allProductIds } })
      .populate(
        'vendorId',
        'title arabicTitle description arabicDescription avatarUrl rating totalRatings totalSumRatings status'
      )
      .lean()
      .exec()) as any[];

    // Create a map of valid product IDs (products with valid vendors that aren't pending)
    const validProductIds = new Set(
      allProducts
        .filter(
          (p: any) =>
            p.vendorId &&
            p.vendorId.status !== 'pending'
        )
        .map((p: any) => p._id.toString())
    );

    // Filter favourites to only include those with valid products
    const validFavourites = allFavourites.filter((fav) =>
      validProductIds.has(fav.productId.toString())
    );

    // Calculate total records based on valid favourites
    const totalRecords = validFavourites.length;

    // Apply pagination to valid favourites
    const paginatedFavourites = validFavourites.slice(skip, skip + perpage);

    // Get product IDs from paginated favourites
    const productIds = paginatedFavourites.map((fav) => fav.productId);

    if (productIds.length === 0) {
      return {
        records: [],
        pagination: {
          totalRecords,
          page,
          limit: perpage,
          totalPages: Math.ceil(totalRecords / perpage) || 1,
        },
      };
    }

    // Get products with populated vendor, category, and subcategory data
    const products = (await this.productModel
      .find({ _id: { $in: productIds } })
      .populate(
        'vendorId',
        'title arabicTitle description arabicDescription avatarUrl rating totalRatings totalSumRatings status'
      )
      .lean()
      .exec()) as any[];

    // Build promotion lookup for discount calculation
    const promotionIds = Array.from(
      new Set(
        products
          .map((p: any) => p.promotionId)
          .filter((id: any) => !!id)
          .map((id: any) => id.toString())
      )
    );

    const promotions =
      promotionIds.length > 0
        ? await this.promotionModel
            .find({ _id: { $in: promotionIds } })
            .lean()
            .exec()
        : [];
    const promotionLookup = new Map(promotions.map((p: any) => [p._id.toString(), p]));

    // Group products by vendor
    const vendorGroups = new Map();

    for (const product of products) {
      // Skip products with null vendorId or vendor status is pending
      if (
        !(product as any).vendorId ||
        (product as any).vendorId.status === 'pending'
      ) {
        console.log(
          `Skipping product ${
            (product as any)._id
          } due to missing vendor or vendor status is pending`
        );
        continue;
      }

      const vendorId = (product as any).vendorId._id.toString();

      if (!vendorGroups.has(vendorId)) {
        vendorGroups.set(vendorId, {
          _id: null, // Will be set from first favourite
          userId: null, // Will be set from first favourite
          productId: null, // Will be set from first favourite
          createdAt: null, // Will be set from first favourite
          updatedAt: null, // Will be set from first favourite
          __v: 0,
          vendor: {
            id: (product as any).vendorId._id,
            title: (product as any).vendorId.title,
            arabicTitle: (product as any).vendorId.arabicTitle,
            description: (product as any).vendorId.description,
            arabicDescription: (product as any).vendorId.arabicDescription,
            avatarUrl: (product as any).vendorId.avatarUrl,
            rating: (product as any).vendorId.rating,
            totalRatings: (product as any).vendorId.totalRatings,
            totalSumRatings: (product as any).vendorId.totalSumRatings,
            status: (product as any).vendorId.status,
            relatedProducts: [],
          },
        });
      }

      // Add product to vendor group
      const productData = {
        _id: (product as any)._id,
        title: (product as any).title,
        arabicTitle: (product as any).arabicTitle,
        slug: (product as any).slug,
        vendorId: (product as any).vendorId._id,
        userId: (product as any).userId,
        imageUrl: (product as any).imageUrl,
        productImagesUrls: (product as any).productImagesUrls || [],
        description: (product as any).description,
        arabicDescription: (product as any).arabicDescription,
        rating: (product as any).rating,
        totalRatings: (product as any).totalRatings,
        totalSumRatings: (product as any).totalSumRatings,
        productQuantity: (product as any).productQuantity,
        productMeasurementUnit: (product as any).productMeasurementUnit,
        productPrice: (product as any).productPrice,
        currency: (product as any).currency,
        totalStock: (product as any).totalStock,
        onSale: (product as any).onSale,
        promotionId: (product as any).promotionId,
        isFeatured: (product as any).isFeatured,
        orderPurchaseRedeemGiftPoint: (product as any).orderPurchaseRedeemGiftPoint,
        productPricingRedeemPoint: (product as any).productPricingRedeemPoint,
        isProductAvailableOnRedeemPurchase: (product as any).isProductAvailableOnRedeemPurchase,
        isPurchaseGivingRedeemGift: (product as any).isPurchaseGivingRedeemGift,
        tags: (product as any).tags || [],
        variants: (product as any).variants || [],
        isActive: (product as any).isActive,
        outOfStock: (product as any).outOfStock,
        createdAt: (product as any).createdAt,
        updatedAt: (product as any).updatedAt,
        favourited: true, // Since these are from favourites
        category: {
          id: (product as any).categoryId._id,
          title: (product as any).categoryId.title,
          arabicTitle: (product as any).categoryId.arabicTitle,
          isActive: (product as any).categoryId.isActive,
        },
        subCategory: {
          id: (product as any).subCategoryId._id,
          title: (product as any).subCategoryId.title,
          arabicTitle: (product as any).subCategoryId.arabicTitle,
          isActive: (product as any).subCategoryId.isActive,
        },
      };

      // Apply discount calculation similar to ProductsService
      const promotion = (product as any).promotionId
        ? promotionLookup.get((product as any).promotionId.toString())
        : null;
      const discountInfo = this.calculateDiscount(product as any, promotion);
      const shouldIncludeDiscountFields = !(
        (product as any).onSale === false && !(product as any).promotionId
      );
      if (shouldIncludeDiscountFields) {
        (productData as any).discountPrice = discountInfo.discountPrice;
        (productData as any).originalPrice = (product as any).productPrice;
        (productData as any).appliedDiscount = discountInfo.appliedDiscount;
        (productData as any).discountReason = discountInfo.discountReason;
        (productData as any).savings = discountInfo.savings;
      }

      vendorGroups.get(vendorId).vendor.relatedProducts.push(productData);
    }

    // Set favourite data from the first favourite for each vendor group
    for (const [vendorId, group] of vendorGroups) {
      const firstFavourite = paginatedFavourites.find((fav) => {
        const product = products.find((p) => p._id.toString() === fav.productId.toString());
        return (
          product &&
          (product as any).vendorId &&
          (product as any).vendorId._id.toString() === vendorId
        );
      });

      if (firstFavourite) {
        const fav = firstFavourite as any;
        group._id = fav._id;
        group.userId = fav.userId;
        group.productId = fav.productId;
        group.createdAt = fav.createdAt;
        group.updatedAt = fav.updatedAt;
      }
    }

    // Convert map to array
    const records = Array.from(vendorGroups.values());

    // If no valid products found, return empty result
    if (records.length === 0) {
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

    return {
      records,
      pagination: {
        totalRecords,
        page,
        limit: perpage,
        totalPages: Math.ceil(totalRecords / perpage) || 1,
      },
    };
  }

  async isFavourited(userId: string, productId: string) {
    const exists = await this.favouriteModel.exists({
      userId: new Types.ObjectId(userId),
      productId: new Types.ObjectId(productId),
    });
    return { favourited: !!exists };
  }
}
