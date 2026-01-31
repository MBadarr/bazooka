import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { FilterQuery, Model, Types } from "mongoose";
import { Category } from "../categories/schemas/category.schema";
import { Product, ProductDocument, ProductStatus } from "../products/schemas/product.schema";
import {
  Vendor,
  VendorDocument,
  VendorStatus,
} from "../vendors/schemas/vendor.schema";
import {
  Promotion,
  PromotionDocument,
} from "../promotions/schemas/promotions.schema";
import { SubCategory } from "../subcategories/schemas/subcategory.schema";
import { Favourite } from "../favourites/schemas/favourite.schema";

@Injectable()
export class HomeService {
  constructor(
    @InjectModel(Category.name) private readonly categoryModel: Model<Category>,
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,
    @InjectModel(Vendor.name)
    private readonly vendorModel: Model<VendorDocument>,
    @InjectModel(Promotion.name)
    private readonly promotionModel: Model<PromotionDocument>,
    @InjectModel(SubCategory.name)
    private readonly subCategoryModel: Model<SubCategory>,
    @InjectModel(Favourite.name)
    private readonly favouriteModel: Model<Favourite>
  ) {}

  async getAllCategories() {
    // Fetch all categories
    const categories = await this.categoryModel
      .find({})
      .sort({ sortOrder: 1, title: 1 })
      .lean({ virtuals: true })
      .exec();

    // Fetch all subcategories
    const subcategories = await this.subCategoryModel
      .find({})
      .sort({ sortOrder: 1, title: 1 })
      .lean({ virtuals: true })
      .exec();

    // Group subcategories by categoryId
    const subcategoriesByCategory = new Map<string, any[]>();
    subcategories.forEach((subcategory) => {
      const categoryId = subcategory.categoryId.toString();
      if (!subcategoriesByCategory.has(categoryId)) {
        subcategoriesByCategory.set(categoryId, []);
      }
      subcategoriesByCategory?.get(categoryId)?.push(subcategory);
    });

    // Add subcategories to each category
    return categories.map((category) => ({
      ...category,
      subcategories: subcategoriesByCategory.get(category._id.toString()) || [],
    }));
  }

  async getOnSaleProducts(query?: any, userId?: string) {
    const filter: FilterQuery<ProductDocument> = {
      onSale: true,
      isActive: true,
      productStatus: ProductStatus.ACTIVE,
      deletedAt: { $exists: false },
    } as any;
    const page = query && query.page && +query.page > 0 ? +query.page : 1;
    const perpage =
      query && query.perpage && +query.perpage > 0 ? +query.perpage : 10;
    const skip = (page - 1) * perpage;

    // First, get all non-PENDING vendors to filter products
    const activeVendors = await this.vendorModel
      .find({ status: { $ne: VendorStatus.PENDING } })
      .select("_id")
      .lean()
      .exec();
    const activeVendorIds = activeVendors.map((v) => v._id);

    // Update filter to only include products from non-PENDING vendors
    if (activeVendorIds.length > 0) {
      filter.vendorId = { $in: activeVendorIds };
    } else {
      // If no active vendors, return empty result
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

    // Get products first
    const [items, totalRecords] = await Promise.all([
      this.productModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(perpage)
        .lean({ virtuals: true })
        .exec(),
      this.productModel.countDocuments(filter),
    ]);

    if (items.length === 0) {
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

    // Group products by vendor and fetch vendor/promotion/category/subcategory data separately
    const vendorMap = new Map();
    const vendorIds = new Set<string>();
    const promotionIds = new Set<string>();
    const categoryIds = new Set<string>();
    const subCategoryIds = new Set<string>();

    // Collect unique IDs
    for (const product of items) {
      vendorIds.add(product.vendorId.toString());
      if (product.promotionId) {
        promotionIds.add(product.promotionId.toString());
      }
      categoryIds.add(product.categoryId.toString());
      if (product.subCategoryId) {
        subCategoryIds.add(product.subCategoryId.toString());
      }
    }

    // Fetch vendors, promotions, categories, and subcategories in parallel
    const [vendors, promotions, categories, subcategories] = await Promise.all([
      this.vendorModel
        .find({ _id: { $in: Array.from(vendorIds) } })
        .lean()
        .exec(),
      promotionIds.size > 0
        ? this.promotionModel
            .find({ _id: { $in: Array.from(promotionIds) } })
            .lean()
            .exec()
        : [],
      this.categoryModel
        .find({ _id: { $in: Array.from(categoryIds) } })
        .lean()
        .exec(),
      this.subCategoryModel
        .find({ _id: { $in: Array.from(subCategoryIds) } })
        .lean()
        .exec(),
    ]);

    // Debug: Log promotion data
    // console.log('Fetched promotions:', promotions.length);
    // promotions.forEach(p => {
    //   console.log(`Promotion ${p._id}:`, {
    //     discountType: p.discountType,
    //     discountValue: p.discountValue,
    //     isActive: p.isActive,
    //     startDate: p.promotionStartAt,
    //     endDate: p.promotionEndAt,
    //     now: new Date()
    //   });
    // });

    // Create lookup maps
    const vendorLookup = new Map(vendors.map((v) => [v._id.toString(), v]));
    const promotionLookup = new Map(
      promotions.map((p) => [p._id.toString(), p])
    );
    const categoryLookup = new Map(
      categories.map((c) => [c._id.toString(), c])
    );
    const subCategoryLookup = new Map(
      subcategories.map((sc) => [sc._id.toString(), sc])
    );

    // Get user's favourites if userId is provided
    let userFavourites = new Set<string>();
    if (userId) {
      const favourites = await this.favouriteModel
        .find({ userId: new Types.ObjectId(userId) })
        .select("productId")
        .lean()
        .exec();
      userFavourites = new Set(favourites.map((f) => f.productId.toString()));
    }

    // Process products - exclude those with PENDING vendors (double-check)
    for (const product of items) {
      const vendorId = product.vendorId.toString();
      const vendor = vendorLookup.get(vendorId);

      // Skip products if vendor is not found or vendor status is PENDING
      if (!vendor || vendor.status === VendorStatus.PENDING) {
        continue;
      }

      if (!vendorMap.has(vendorId)) {
        vendorMap.set(vendorId, {
          vendor: {
            id: vendor?._id?.toString(),
            title: vendor?.title,
            arabicTitle: vendor?.arabicTitle,
            description: vendor?.description,
            arabicDescription: vendor?.arabicDescription,
            avatarUrl: vendor?.avatarUrl,
            rating: vendor?.rating || 0,
            totalRatings: vendor?.totalRatings || 0,
            totalSumRatings: vendor?.totalSumRatings || 0,
            status: vendor?.status,
          },
          relatedProducts: [],
        });
      }

      // Calculate discount price at runtime
      let discountPrice = product.productPrice;
      let appliedDiscount = 0;
      let discountReason = "No active promotion";

      if (product.promotionId) {
        const promotion = promotionLookup.get(product.promotionId.toString());

        if (promotion) {
          const now = new Date();
          const startDate = new Date(promotion.promotionStartAt);
          const endDate = new Date(promotion.promotionEndAt);

          // Check if promotion is active and within date range
          if (promotion.isActive && now >= startDate && now <= endDate) {
            if (promotion.discountType === "PERCENTAGE") {
              appliedDiscount = promotion.discountValue;
              discountPrice =
                product.productPrice * (1 - promotion.discountValue / 100);
              discountReason = `Active promotion: ${promotion.discountValue}% off`;
            }
          } else {
            if (!promotion.isActive) {
              discountReason = "Promotion is inactive";
            } else if (now < startDate) {
              discountReason = "Promotion not started yet";
            } else if (now > endDate) {
              discountReason = "Promotion has expired";
            }
          }
        } else {
          discountReason = "Promotion not found";
        }
      }

      // Get category and subcategory objects
      const category = categoryLookup.get(product.categoryId.toString());
      const subCategory = product.subCategoryId
        ? subCategoryLookup.get(product.subCategoryId.toString())
        : null;

      vendorMap.get(vendorId).relatedProducts.push({
        ...product,
        discountPrice: Math.round(discountPrice * 100) / 100, // Round to 2 decimal places
        originalPrice: product.productPrice,
        promotionId: product.promotionId?.toString() || null,
        appliedDiscount: appliedDiscount,
        discountReason: discountReason,
        savings: Math.round((product.productPrice - discountPrice) * 100) / 100,
        favourited: userId ? userFavourites.has(product._id.toString()) : false,
        category: category
          ? {
              id: category._id.toString(),
              title: category.title,
              arabicTitle: category.arabicTitle,
              isActive: category.isActive,
            }
          : null,
        subCategory: subCategory
          ? {
              id: subCategory._id.toString(),
              title: subCategory.title,
              arabicTitle: subCategory.arabicTitle,
              isActive: subCategory.isActive,
            }
          : null,
        // Remove the old ID fields
        categoryId: undefined,
        subCategoryId: undefined,
      });
    }

    // Convert map to array
    const vendorProducts = Array.from(vendorMap.values());

    return {
      records: vendorProducts,
      pagination: {
        totalRecords,
        page,
        limit: perpage,
        totalPages: Math.ceil(totalRecords / perpage) || 1,
      },
    };
  }

  async getActiveVendors(query?: any) {
    const filter: any = { status: VendorStatus.ACTIVE, isFeatured: true };
    const page = query && query.page && +query.page > 0 ? +query.page : 1;
    const perpage =
      query && query.perpage && +query.perpage > 0 ? +query.perpage : 10;
    const skip = (page - 1) * perpage;
    const [items, totalRecords] = await Promise.all([
      this.vendorModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(perpage)
        .lean({ virtuals: true })
        .exec(),
      this.vendorModel.countDocuments(filter),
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

  async getFeaturedProducts(query?: any, userId?: string) {
    const filter: FilterQuery<ProductDocument> = {
      isFeatured: true,
      isActive: true,
      productStatus: ProductStatus.ACTIVE,
      deletedAt: { $exists: false },
    } as any;
    const page = query && query.page && +query.page > 0 ? +query.page : 1;
    const perpage =
      query && query.perpage && +query.perpage > 0 ? +query.perpage : 10;
    const skip = (page - 1) * perpage;

    // First, get all non-PENDING vendors to filter products
    const activeVendors = await this.vendorModel
      .find({ status: { $ne: VendorStatus.PENDING } })
      .select("_id")
      .lean()
      .exec();
    const activeVendorIds = activeVendors.map((v) => v._id);

    // Update filter to only include products from non-PENDING vendors
    if (activeVendorIds.length > 0) {
      filter.vendorId = { $in: activeVendorIds };
    } else {
      // If no active vendors, return empty result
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

    // Get products first
    const [items, totalRecords] = await Promise.all([
      this.productModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(perpage)
        .lean({ virtuals: true })
        .exec(),
      this.productModel.countDocuments(filter),
    ]);

    if (items.length === 0) {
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

    // Group products by vendor and fetch vendor/promotion/category/subcategory data separately
    const vendorMap = new Map();
    const vendorIds = new Set<string>();
    const promotionIds = new Set<string>();
    const categoryIds = new Set<string>();
    const subCategoryIds = new Set<string>();

    // Collect unique IDs
    for (const product of items) {
      vendorIds.add(product.vendorId.toString());
      if (product.promotionId) {
        promotionIds.add(product.promotionId.toString());
      }
      categoryIds.add(product.categoryId.toString());
      if (product.subCategoryId) {
        subCategoryIds.add(product.subCategoryId.toString());
      }
    }

    // Fetch vendors, promotions, categories, and subcategories in parallel
    const [vendors, promotions, categories, subcategories] = await Promise.all([
      this.vendorModel
        .find({ _id: { $in: Array.from(vendorIds) } })
        .lean()
        .exec(),
      promotionIds.size > 0
        ? this.promotionModel
            .find({ _id: { $in: Array.from(promotionIds) } })
            .lean()
            .exec()
        : [],
      this.categoryModel
        .find({ _id: { $in: Array.from(categoryIds) } })
        .lean()
        .exec(),
      this.subCategoryModel
        .find({ _id: { $in: Array.from(subCategoryIds) } })
        .lean()
        .exec(),
    ]);

    // Create lookup maps
    const vendorLookup = new Map(vendors.map((v) => [v._id.toString(), v]));
    const promotionLookup = new Map(
      promotions.map((p) => [p._id.toString(), p])
    );
    const categoryLookup = new Map(
      categories.map((c) => [c._id.toString(), c])
    );
    const subCategoryLookup = new Map(
      subcategories.map((sc) => [sc._id.toString(), sc])
    );

    // Get user's favourites if userId is provided
    let userFavourites = new Set<string>();
    if (userId) {
      const favourites = await this.favouriteModel
        .find({ userId: new Types.ObjectId(userId) })
        .select("productId")
        .lean()
        .exec();
      userFavourites = new Set(favourites.map((f) => f.productId.toString()));
    }

    // Process products - exclude those with PENDING vendors (double-check)
    for (const product of items) {
      const vendorId = product.vendorId.toString();
      const vendor = vendorLookup.get(vendorId);

      // Skip products if vendor is not found or vendor status is PENDING
      if (!vendor || vendor.status === VendorStatus.PENDING) {
        continue;
      }

      if (!vendorMap.has(vendorId)) {
        vendorMap.set(vendorId, {
          vendor: {
            id: vendor?._id?.toString(),
            title: vendor?.title,
            arabicTitle: vendor?.arabicTitle,
            description: vendor?.description,
            arabicDescription: vendor?.arabicDescription,
            avatarUrl: vendor?.avatarUrl,
            rating: vendor?.rating || 0,
            totalRatings: vendor?.totalRatings || 0,
            totalSumRatings: vendor?.totalSumRatings || 0,
            status: vendor?.status,
          },
          relatedProducts: [],
        });
      }

      // Calculate discount price at runtime
      let discountPrice = product.productPrice;
      let appliedDiscount = 0;
      let discountReason = "No active promotion";

      if (product.promotionId) {
        const promotion = promotionLookup.get(product.promotionId.toString());

        if (promotion) {
          const now = new Date();
          const startDate = new Date(promotion.promotionStartAt);
          const endDate = new Date(promotion.promotionEndAt);

          // Check if promotion is active and within date range
          if (promotion.isActive && now >= startDate && now <= endDate) {
            if (promotion.discountType === "PERCENTAGE") {
              appliedDiscount = promotion.discountValue;
              discountPrice =
                product.productPrice * (1 - promotion.discountValue / 100);
              discountReason = `Active promotion: ${promotion.discountValue}% off`;
            }
          } else {
            if (!promotion.isActive) {
              discountReason = "Promotion is inactive";
            } else if (now < startDate) {
              discountReason = "Promotion not started yet";
            } else if (now > endDate) {
              discountReason = "Promotion has expired";
            }
          }
        } else {
          discountReason = "Promotion not found";
        }
      }

      // Get category and subcategory objects
      const category = categoryLookup.get(product.categoryId.toString());
      const subCategory = product.subCategoryId
        ? subCategoryLookup.get(product.subCategoryId.toString())
        : null;

      // For featured products: if onSale is false and promotionId is null, don't include discount fields
      const shouldIncludeDiscountFields = !(
        product.onSale === false && !product.promotionId
      );

      const productData: unknown = {
        ...product,
        favourited: userId ? userFavourites.has(product._id.toString()) : false,
        category: category
          ? {
              id: category._id.toString(),
              title: category.title,
              arabicTitle: category.arabicTitle,
              isActive: category.isActive,
            }
          : null,
        subCategory: subCategory
          ? {
              id: subCategory._id.toString(),
              title: subCategory.title,
              arabicTitle: subCategory.arabicTitle,
              isActive: subCategory.isActive,
            }
          : null,
        // Remove the old ID fields
        categoryId: undefined,
        subCategoryId: undefined,
      };

      // Only include discount-related fields if the product should have them
      if (shouldIncludeDiscountFields) {
        (productData as any).discountPrice =
          Math.round(discountPrice * 100) / 100;
        (productData as any).originalPrice = product.productPrice;
        (productData as any).promotionId =
          product.promotionId?.toString() || null;
        (productData as any).appliedDiscount = appliedDiscount;
        (productData as any).discountReason = discountReason;
        (productData as any).savings =
          Math.round((product.productPrice - discountPrice) * 100) / 100;
      }

      vendorMap.get(vendorId).relatedProducts.push(productData);
    }

    // Convert map to array
    const vendorProducts = Array.from(vendorMap.values());

    return {
      records: vendorProducts,
      pagination: {
        totalRecords,
        page,
        limit: perpage,
        totalPages: Math.ceil(totalRecords / perpage) || 1,
      },
    };
  }
}
