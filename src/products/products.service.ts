import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { Product, ProductDocument, ProductStatus } from './schemas/product.schema';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { FilterProductsDto } from './dto/filter-products.dto';
import { Vendor, VendorDocument } from '../vendors/schemas/vendor.schema';
import { Kyc, KycDocument } from '../kyc/schemas/kyc.schema';
import { Favourite } from '../favourites/schemas/favourite.schema';
import { Promotion, PromotionDocument } from '../promotions/schemas/promotions.schema';
import { Category } from '../categories/schemas/category.schema';
import { SubCategory } from '../subcategories/schemas/subcategory.schema';
import { PopularitySort } from './enums/filter.enums';
import { FilterResponseDto, VendorInfoDto, PromotionInfoDto } from './dto/filter-response.dto';
import { DiscountType } from '../promotions/schemas/promotions.schema';
import { NotificationsService } from '../notifications/notifications.service';
import {
  RecipientType,
  NotificationType,
  NotificationPriority,
} from '../notifications/schemas/system-notification.schema';
import { UserRole } from '../users/schemas/user.enums';
import { ActiveVendorProductSummaryDto } from './dto/active-vendor-product-summary.dto';
import { VendorStatus } from '../vendors/schemas/vendor.schema';

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,
    @InjectModel(Vendor.name)
    private readonly vendorModel: Model<VendorDocument>,
    @InjectModel(Kyc.name) private readonly kycModel: Model<KycDocument>,
    @InjectModel(Favourite.name) private readonly favouriteModel: Model<Favourite>,
    @InjectModel(Promotion.name) private readonly promotionModel: Model<PromotionDocument>,
    @InjectModel(Category.name) private readonly categoryModel: Model<Category>,
    @InjectModel(SubCategory.name) private readonly subCategoryModel: Model<SubCategory>,
    private readonly notificationsService: NotificationsService
  ) {}

  /**
   * Update products when vendor is deleted or inactive
   * Sets productStatus to INACTIVE and isActive to false
   */
  private async updateProductsForDeletedVendor(vendorId: Types.ObjectId): Promise<void> {
    try {
      await this.productModel
        .updateMany(
          { vendorId },
          {
            $set: {
              productStatus: ProductStatus.INACTIVE,
              isActive: false,
            },
          }
        )
        .exec();
    } catch (error) {
      this.logger.error(`Failed to update products for deleted vendor ${vendorId}:`, error);
    }
  }

  /**
   * Update products for active vendors - set productStatus to PENDING
   */
  private async updateProductsForActiveVendor(vendorId: Types.ObjectId): Promise<void> {
    try {
      await this.productModel
        .updateMany(
          { vendorId },
          {
            $set: {
              productStatus: ProductStatus.PENDING,
            },
          }
        )
        .exec();
    } catch (error) {
      this.logger.error(`Failed to update products for active vendor ${vendorId}:`, error);
    }
  }

  /**
   * Filter products to exclude those with deleted or pending vendors
   * Also updates products if their vendor is deleted/inactive
   */
  private async filterProductsByVendorStatus(products: any[]): Promise<any[]> {
    if (products.length === 0) return [];

    // Get unique vendor IDs
    const vendorIds = Array.from(
      new Set(
        products
          .map((p) => p.vendorId?.toString())
          .filter((id) => id !== null && id !== undefined)
      )
    ).map((id) => new Types.ObjectId(id));

    if (vendorIds.length === 0) return [];

    // Fetch vendors
    const vendors = await this.vendorModel
      .find({ _id: { $in: vendorIds } })
      .select('_id status')
      .lean()
      .exec();

    const vendorStatusMap = new Map(
      vendors.map((v) => [v._id.toString(), v.status])
    );

    // Filter products based on vendor status (read-only, no updates)
    const validProducts: any[] = [];

    for (const product of products) {
      const vendorId = product.vendorId?.toString();
      if (!vendorId) {
        continue; // Skip products without vendorId
      }

      const vendorStatus = vendorStatusMap.get(vendorId);

      // If vendor is not found, skip the product
      if (vendorStatus === undefined) {
        continue;
      }

      // If vendor status is PENDING, exclude the product
      if (vendorStatus === VendorStatus.PENDING) {
        continue; // Exclude from results
      }

      // If vendor status is ACTIVE, include the product
      if (vendorStatus === VendorStatus.ACTIVE) {
        validProducts.push(product);
        continue;
      }

      // If vendor is inactive (deleted), exclude the product
      if (vendorStatus === VendorStatus.INACTIVE) {
        continue; // Exclude from results
      }

      // For other statuses (REJECTED, SUSPENDED), exclude the product
    }

    return validProducts;
  }

  /**
   * Get all admin and sub-admin user IDs for system notifications
   */
  private async getAdminUserIds(): Promise<string[]> {
    try {
      // Import User model dynamically to avoid circular dependency
      const userModel = this.productModel.db.model('User');

      const adminUsers = await userModel
        .find({
          roles: { $in: [UserRole.ADMIN, UserRole.SUB_ADMIN] },
          status: 'active',
        })
        .select('_id')
        .exec();

      return adminUsers.map((user) => user._id.toString());
    } catch (error) {
      this.logger.error('Failed to get admin user IDs for notifications:', error);
      return [];
    }
  }

  /**
   * Create system notifications for all admin users
   */
  private async createAdminNotifications(notificationData: {
    notificationType: NotificationType;
    title: string;
    message: string;
    relatedProductId?: string;
    relatedUserId?: string;
    metadata?: Record<string, unknown>;
    priority?: NotificationPriority;
  }): Promise<void> {
    try {
      const adminIds = await this.getAdminUserIds();

      if (adminIds.length === 0) {
        this.logger.warn('No admin users found for system notification');
        return;
      }

      const notifications = adminIds.map((adminId) => ({
        recipientType: RecipientType.ADMIN,
        recipientId: adminId,
        notificationType: notificationData.notificationType,
        title: notificationData.title,
        message: notificationData.message,
        relatedProductId: notificationData.relatedProductId,
        relatedUserId: notificationData.relatedUserId,
        metadata: notificationData.metadata || {},
        priority: notificationData.priority || NotificationPriority.NORMAL,
      }));

      await this.notificationsService.createSystemNotificationsBatch(notifications);
    } catch (error) {
      this.logger.error('Failed to create admin notifications:', error);
    }
  }

  private async mapProductWithFavourite(product: any, userId?: string) {
    const plain = typeof product.toJSON === 'function' ? product.toJSON() : product;

    // Apply runtime discount calculation
    const productWithDiscount = await this.applyRuntimeDiscount(plain);

    if (!userId) return { ...productWithDiscount, favourited: false };

    const exists = await this.favouriteModel.exists({
      userId: new Types.ObjectId(userId),
      productId: new Types.ObjectId(plain.id || plain._id),
    });

    return { ...productWithDiscount, favourited: !!exists };
  }

  /**
   * Apply runtime discount calculation to product
   * @param product - Product object
   * @returns Product with calculated discount price
   */
  private async applyRuntimeDiscount(product: any) {
    // If product is not on sale or has no promotion, return as is
    if (!product.onSale || !product.promotionId) {
      return {
        ...product,
        originalPrice: product.productPrice,
        discountedPrice: product.productPrice,
        discountAmount: 0,
        discountPercentage: 0,
      };
    }

    try {
      // Fetch promotion details
      const promotion = await this.promotionModel.findById(product.promotionId).exec();

      if (!promotion || !promotion.isActive) {
        return {
          ...product,
          originalPrice: product.productPrice,
          discountedPrice: product.productPrice,
          discountAmount: 0,
          discountPercentage: 0,
        };
      }

      // Check if promotion is currently active (within date range)
      const now = new Date();
      if (now < promotion.promotionStartAt || now > promotion.promotionEndAt) {
        return {
          ...product,
          originalPrice: product.productPrice,
          discountedPrice: product.productPrice,
          discountAmount: 0,
          discountPercentage: 0,
        };
      }

      // Apply discount only if discount value > 1
      if (promotion.discountValue > 1) {
        const originalPrice = product.productPrice;
        let discountAmount = 0;
        let discountedPrice = originalPrice;

        // Calculate discount based on percentage (since we only support PERCENTAGE now)
        if (promotion.discountType === 'PERCENTAGE') {
          discountAmount = (originalPrice * promotion.discountValue) / 100;
          discountedPrice = Math.max(0, originalPrice - discountAmount);
        }

        return {
          ...product,
          originalPrice,
          discountedPrice: Math.round(discountedPrice * 100) / 100, // Round to 2 decimal places
          discountAmount: Math.round(discountAmount * 100) / 100,
          discountPercentage: promotion.discountValue,
        };
      }

      // If discount value <= 1, return original price
      return {
        ...product,
        originalPrice: product.productPrice,
        discountedPrice: product.productPrice,
        discountAmount: 0,
        discountPercentage: 0,
      };
    } catch (error) {
      // If there's an error fetching promotion, return original price
      console.error('Error applying runtime discount:', error);
      return {
        ...product,
        originalPrice: product.productPrice,
        discountedPrice: product.productPrice,
        discountAmount: 0,
        discountPercentage: 0,
      };
    }
  }

  /**
   * Helper method to fetch related data for products
   * @param products - Array of products
   * @returns Object containing lookup maps for vendors, promotions, categories, subcategories
   */
  private async fetchRelatedDataForProducts(products: any[]) {
    const vendorIds = new Set<string>();
    const promotionIds = new Set<string>();
    const categoryIds = new Set<string>();
    const subCategoryIds = new Set<string>();

    // Collect unique IDs
    for (const product of products) {
      if (product.vendorId) {
        vendorIds.add(product.vendorId.toString());
      }
      if (product.promotionId) {
        promotionIds.add(product.promotionId.toString());
      }
      if (product.categoryId) {
        categoryIds.add(product.categoryId.toString());
      }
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
    return {
      vendorLookup: new Map(vendors.map((v) => [v._id.toString(), v])),
      promotionLookup: new Map(promotions.map((p) => [p._id.toString(), p])),
      categoryLookup: new Map(categories.map((c) => [c._id.toString(), c])),
      subCategoryLookup: new Map(subcategories.map((sc) => [sc._id.toString(), sc])),
    };
  }

  /**
   * Helper method to get user's favourites
   * @param userId - User ID
   * @returns Set of favourited product IDs
   */
  private async getUserFavourites(userId?: string): Promise<Set<string>> {
    if (!userId) return new Set<string>();

    const favourites = await this.favouriteModel
      .find({ userId: new Types.ObjectId(userId) })
      .select('productId')
      .lean()
      .exec();

    return new Set(favourites.map((f) => f.productId.toString()));
  }

  /**
   * Helper method to calculate discount for a product
   * @param product - Product data
   * @param promotion - Promotion data
   * @returns Object containing discount information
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

  /**
   * Helper method to enhance a single product with related data
   * @param product - Product data
   * @param vendorLookup - Vendor lookup map
   * @param promotionLookup - Promotion lookup map
   * @param categoryLookup - Category lookup map
   * @param subCategoryLookup - Subcategory lookup map
   * @param userFavourites - Set of favourited product IDs
   * @returns Enhanced product data
   */
  private enhanceProductWithRelatedData(
    product: any,
    vendorLookup: Map<string, any>,
    promotionLookup: Map<string, any>,
    categoryLookup: Map<string, any>,
    subCategoryLookup: Map<string, any>,
    userFavourites: Set<string>
  ) {
    // Convert Mongoose document to plain object
    const plainProduct = typeof product.toJSON === 'function' ? product.toJSON() : product;

    // Debug: Check if plainProduct has required fields
    if (!plainProduct._id && !plainProduct.id) {
      console.error('Product missing ID:', plainProduct);
    }

    const vendor = plainProduct.vendorId
      ? vendorLookup.get(plainProduct.vendorId?.toString() || '')
      : null;
    const promotion = plainProduct.promotionId
      ? promotionLookup.get(plainProduct.promotionId?.toString() || '')
      : null;
    const category = plainProduct.categoryId
      ? categoryLookup.get(plainProduct.categoryId?.toString() || '')
      : null;
    const subCategory = plainProduct.subCategoryId
      ? subCategoryLookup.get(plainProduct.subCategoryId?.toString() || '')
      : null;

    // Calculate discount
    const discountInfo = this.calculateDiscount(plainProduct, promotion);

    // Determine if discount fields should be included
    const shouldIncludeDiscountFields = !(
      plainProduct.onSale === false && !plainProduct.promotionId
    );

    // Normalize list-like fields to arrays to ensure consistent API contract
    const normalizeToArray = (val: any) => {
      if (val == null) return [];
      if (Array.isArray(val)) return val.filter((x) => x !== null && x !== undefined);
      return [val];
    };

    const enhancedProduct: any = {
      ...plainProduct,
      // Ensure array fields are always arrays
      productImagesUrls: normalizeToArray(plainProduct.productImagesUrls),
      tags: normalizeToArray(plainProduct.tags),
      variants: normalizeToArray(plainProduct.variants),
      favourited: userFavourites.has(
        plainProduct._id?.toString() || plainProduct.id?.toString() || ''
      ),
      category: category
        ? {
            id: category._id?.toString() || category.id?.toString() || '',
            title: category.title || '',
            arabicTitle: category.arabicTitle || '',
            isActive: category.isActive || false,
          }
        : null,
      subCategory: subCategory
        ? {
            id: subCategory._id?.toString() || subCategory.id?.toString() || '',
            title: subCategory.title || '',
            arabicTitle: subCategory.arabicTitle || '',
            isActive: subCategory.isActive || false,
          }
        : null,
      // Keep vendorId, categoryId, subCategoryId in the product
      // Remove categoryId and subCategoryId from response but keep vendorId
      categoryId: undefined,
      subCategoryId: undefined,
    };

    // Add discount fields conditionally
    if (shouldIncludeDiscountFields) {
      enhancedProduct.discountPrice = discountInfo.discountPrice;
      enhancedProduct.originalPrice = plainProduct.productPrice;
      enhancedProduct.promotionId = plainProduct.promotionId?.toString() || null;
      enhancedProduct.appliedDiscount = discountInfo.appliedDiscount;
      enhancedProduct.discountReason = discountInfo.discountReason;
      enhancedProduct.savings = discountInfo.savings;
    }

    return enhancedProduct;
  }

  /**
   * Helper method to group products by vendor
   * @param products - Array of enhanced products
   * @param vendorLookup
   * @returns Array of vendor-grouped products
   */
  private groupProductsByVendor(products: any[], vendorLookup: Map<string, any>) {
    const vendorMap = new Map();

    for (const product of products) {
      if (!product.vendorId) {
        // Handle products without vendorId by creating a default vendor entry
        const defaultVendorId = 'no-vendor';
        if (!vendorMap.has(defaultVendorId)) {
          vendorMap.set(defaultVendorId, {
            vendor: {
              id: 'no-vendor',
              title: 'Unknown Vendor',
              arabicTitle: 'بائع غير معروف',
              avatarUrl: '',
              rating: 0,
            },
            relatedProducts: [],
          });
        }
        vendorMap.get(defaultVendorId).relatedProducts.push(product);
        continue;
      }

      const vendorId = product.vendorId?.toString() || '';
      const vendor = vendorLookup.get(vendorId);

      if (!vendorMap.has(vendorId)) {
        vendorMap.set(vendorId, {
          vendor: vendor
            ? {
                id: vendor._id?.toString() || vendor.id?.toString() || vendorId,
                title: vendor.title,
                arabicTitle: vendor.arabicTitle,
                description: vendor.description,
                arabicDescription: vendor.arabicDescription,
                avatarUrl: vendor.avatarUrl,
                rating: vendor.rating,
                totalRatings: vendor.totalRatings,
                totalSumRatings: vendor.totalSumRatings,
                status: vendor.status,
              }
            : {
                id: vendorId,
                title: 'Unknown Vendor',
                arabicTitle: 'بائع غير معروف',
                description: '',
                arabicDescription: '',
                avatarUrl: '',
                totalRatings: 0,
                totalSumRatings: 0,
                status: 'UNKNOWN',
                rating: 0,
              },
          relatedProducts: [],
        });
      }

      vendorMap.get(vendorId).relatedProducts.push(product);
    }

    return Array.from(vendorMap.values());
  }

  async findAll(query?: any, userId?: string) {
    // If no query is provided, return all products (not deleted and active)
    const filter: FilterQuery<ProductDocument> = {
      deletedAt: { $exists: false },
      isActive: true,
    };

    if (query) {
      if (query.categoryId) filter.categoryId = query.categoryId;
      if (query.subCategoryId) filter.subCategoryId = query.subCategoryId;
      if (query.vendorId) filter.vendorId = query.vendorId;
      if (query.featured !== undefined)
        filter.isFeatured = query.featured === 'true' || query.featured === true;
      if (query.search) {
        filter.$or = [
          { title: { $regex: query.search, $options: 'i' } },
          { description: { $regex: query.search, $options: 'i' } },
        ];
      }
    }

    // Use "perpage" for limit if provided, otherwise default to 10
    const page = query && query.page && +query.page > 0 ? +query.page : 1;
    const perpage = query && query.perpage && +query.perpage > 0 ? +query.perpage : 10;
    const skip = (page - 1) * perpage;

    // Public list: return all products (not deleted and active)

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

    // Filter products by vendor status (exclude deleted/pending vendors)
    const filteredItems = await this.filterProductsByVendorStatus(items);

    if (filteredItems.length === 0) {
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

    // Fetch related data using helper method
    const { vendorLookup, promotionLookup, categoryLookup, subCategoryLookup } =
      await this.fetchRelatedDataForProducts(filteredItems);

    // Get user's favourites using helper method
    const userFavourites = await this.getUserFavourites(userId);

    // Enhance products with related data
    const enhancedProducts = filteredItems.map((product) =>
      this.enhanceProductWithRelatedData(
        product,
        vendorLookup,
        promotionLookup,
        categoryLookup,
        subCategoryLookup,
        userFavourites
      )
    );

    // Group products by vendor using helper method
    const vendorProducts = this.groupProductsByVendor(enhancedProducts, vendorLookup);

    return {
      records: vendorProducts,
      pagination: {
        totalRecords: filteredItems.length,
        page,
        limit: perpage,
        totalPages: Math.ceil(filteredItems.length / perpage) || 1,
      },
    };
  }

  /**
   * Filter products with vendor-focused response structure
   * @param filterDto - Filter parameters
   * @param userId - Optional user ID for favorite mapping
   * @returns Vendor info with related products and promotion details
   */
  async filterProducts(filterDto: FilterProductsDto, userId?: string): Promise<FilterResponseDto> {
    const filter: FilterQuery<ProductDocument> = {
      deletedAt: { $exists: false },
      isActive: true,
    };

    // Product status filter - default to null (show all), fallback to active
    if (filterDto.productStatus !== null && filterDto.productStatus !== undefined) {
      filter.productStatus = filterDto.productStatus;
    } 

    // Vendor filter (will be overridden by promotionId filter if both are provided)
    if (filterDto.vendorId && !filterDto.promotionId) {
      filter.vendorId = new Types.ObjectId(filterDto.vendorId);
    }

    // Price range filter - handle both original price and discount price
    if (filterDto.minPrice !== undefined || filterDto.maxPrice !== undefined) {
      // Store price range for aggregation pipeline to handle discount price calculation
      (filter as any).priceRange = {
        minPrice: filterDto.minPrice,
        maxPrice: filterDto.maxPrice,
      };
    }

    // Discount range filter (for products on sale) - filters against promotion.discountValue
    if (filterDto.minDiscount !== undefined || filterDto.maxDiscount !== undefined) {
      // Only include products that are on sale
      filter.onSale = true;

      // We need to join with promotions collection to filter by promotion.discountValue
      // This will be handled in the aggregation pipeline using $lookup and $match
      // Store the discount range for later use in aggregation
      (filter as any).discountRange = {
        minDiscount: filterDto.minDiscount,
        maxDiscount: filterDto.maxDiscount,
      };
    }

    // Category filter - convert ObjectId to string for comparison
    if (filterDto.categoryId) {
      // Compare the ObjectId field as string
      filter.$expr = {
        $eq: [{ $toString: '$categoryId' }, filterDto.categoryId],
      };
    }

    // Subcategory filter (array) - convert ObjectId to string for comparison
    if (filterDto.subCategoryIds && filterDto.subCategoryIds.length > 0) {
      if (filter.$expr) {
        // If we already have $expr for categoryId, combine them
        filter.$expr = {
          $and: [
            filter.$expr,
            { $in: [{ $toString: '$subCategoryId' }, filterDto.subCategoryIds] },
          ],
        };
      } else {
        filter.$expr = {
          $in: [{ $toString: '$subCategoryId' }, filterDto.subCategoryIds],
        };
      }
    }

    // Rating filter - products with rating greater than or equal to specified value
    if (filterDto.rating) {
      filter.rating = { $gte: filterDto.rating };
    }

    // Search filter - expanded to cover more fields
    if (filterDto.search && filterDto.search.trim() !== '') {
      const searchTerm = filterDto.search.trim();
      filter.$or = [
        { title: { $regex: searchTerm, $options: 'i' } },
        { arabicTitle: { $regex: searchTerm, $options: 'i' } },
        { description: { $regex: searchTerm, $options: 'i' } },
        { arabicDescription: { $regex: searchTerm, $options: 'i' } },
        { slug: { $regex: searchTerm, $options: 'i' } },
        { tags: { $regex: searchTerm, $options: 'i' } },
        { variants: { $regex: searchTerm, $options: 'i' } },
        { productMeasurementUnit: { $regex: searchTerm, $options: 'i' } },
        { currency: { $regex: searchTerm, $options: 'i' } },
      ];
    }

    // Promotion filter with vendorId validation
    if (filterDto.promotionId) {
      // First, validate that the promotion exists and get its vendorId
      const promotion = await this.promotionModel.findById(filterDto.promotionId).exec();
      if (!promotion) {
        throw new NotFoundException(`Promotion with ID ${filterDto.promotionId} not found`);
      }

      // If vendorId is also provided, validate that it matches the promotion's vendorId
      if (filterDto.vendorId && filterDto.vendorId !== promotion.vendorId) {
        throw new BadRequestException(
          `Vendor ID ${filterDto.vendorId} does not match the vendor ID ${promotion.vendorId} of the specified promotion`
        );
      }

      // Apply the promotionId filter
      filter.promotionId = new Types.ObjectId(filterDto.promotionId);

      // Also filter by vendorId to ensure products belong to the same vendor as the promotion
      filter.vendorId = new Types.ObjectId(promotion.vendorId);
    }

    // Featured filter
    if (filterDto.isFeatured !== null && filterDto.isFeatured !== undefined) {
      filter.isFeatured = filterDto.isFeatured;
    }

    // Redeem purchase availability filter
    if (
      filterDto.isProductAvailableOnRedeemPurchase !== null &&
      filterDto.isProductAvailableOnRedeemPurchase !== undefined
    ) {
      filter.isProductAvailableOnRedeemPurchase = filterDto.isProductAvailableOnRedeemPurchase;
    }

    // Pagination
    const filterPage = filterDto.page || 1;
    const filterPerpage = filterDto.perpage || 10;
    const filterSkip = (filterPage - 1) * filterPerpage;

    // Sorting
    const sortOptions: any = {};
    if (filterDto.popularity) {
      if (filterDto.popularity === PopularitySort.EARLIEST) {
        sortOptions.createdAt = 1; // Ascending (oldest first)
      } else if (filterDto.popularity === PopularitySort.LATEST) {
        sortOptions.createdAt = -1; // Descending (newest first)
      }
    } else {
      // Default sorting by newest first
      sortOptions.createdAt = -1;
    }

    // Check if we need to use aggregation for discount filtering or price filtering
    const needsAggregation =
      (filter as any).discountRange !== undefined || (filter as any).priceRange !== undefined;

    let rawItems: any[];
    let filterTotalRecords: number;

    if (needsAggregation) {
      // Use aggregation pipeline to join with promotions and filter by promotion.discountValue and calculated discount prices
      const discountRange = (filter as any).discountRange;
      const priceRange = (filter as any).priceRange;
      const aggregationPipeline = this.buildDiscountAggregationPipeline(
        filter,
        sortOptions,
        filterSkip,
        filterPerpage,
        discountRange,
        priceRange
      );

      // Remove discountRange and priceRange from filter for aggregation
      delete (filter as any).discountRange;
      delete (filter as any).priceRange;

      const [aggregationResult, countResult] = await Promise.all([
        this.productModel.aggregate(aggregationPipeline).exec(),
        // Count query with same aggregation logic to get total records
        this.productModel
          .aggregate([
            { $match: filter },
            {
              $lookup: {
                from: 'promotions',
                localField: 'promotionId',
                foreignField: '_id',
                as: 'promotion',
              },
            },
            { $unwind: { path: '$promotion', preserveNullAndEmptyArrays: true } },
            ...this.buildPriceAndDiscountMatchStages(discountRange, priceRange),
            {
              $lookup: {
                from: 'vendors',
                localField: 'vendorId',
                foreignField: '_id',
                as: 'vendor',
              },
            },
            { $unwind: { path: '$vendor', preserveNullAndEmptyArrays: false } },
            { $match: { 'vendor.status': VendorStatus.ACTIVE } },
            { $count: 'total' },
          ])
          .exec(),
      ]);

      rawItems = aggregationResult;
      filterTotalRecords = countResult.length > 0 ? countResult[0].total : 0;
    } else {
      // Use regular find query
      const countFilter = { ...filter };
      [rawItems, filterTotalRecords] = await Promise.all([
        this.productModel
          .find(filter)
          .sort(sortOptions)
          .skip(filterSkip)
          .limit(filterPerpage)
          .exec(),
        this.productModel
          .aggregate([
            { $match: countFilter },
            {
              $lookup: {
                from: 'vendors',
                localField: 'vendorId',
                foreignField: '_id',
                as: 'vendor',
              },
            },
            { $unwind: { path: '$vendor', preserveNullAndEmptyArrays: false } },
            { $match: { 'vendor.status': VendorStatus.ACTIVE } },
            { $count: 'total' },
          ])
          .exec()
          .then((result) => (result.length > 0 ? result[0].total : 0)),
      ]);
    }

    if (rawItems.length === 0) {
      return {
        records: [],
        pagination: {
          totalRecords: 0,
          page: filterPage,
          limit: filterPerpage,
          totalPages: 1,
        },
        appliedFilters: this.getAppliedFilters(filterDto),
      };
    }

    // Convert Mongoose documents to plain objects
    const plainItems = rawItems.map((item) =>
      typeof item.toJSON === 'function' ? item.toJSON() : item
    );

    // Filter products by vendor status (exclude deleted/pending vendors)
    const filteredItems = await this.filterProductsByVendorStatus(plainItems);

    if (filteredItems.length === 0) {
      return {
        records: [],
        pagination: {
          totalRecords: filterTotalRecords,
          page: filterPage,
          limit: filterPerpage,
          totalPages: Math.ceil(filterTotalRecords / filterPerpage) || 1,
        },
        appliedFilters: this.getAppliedFilters(filterDto),
      };
    }

    // Fetch related data using helper method
    const { vendorLookup, promotionLookup, categoryLookup, subCategoryLookup } =
      await this.fetchRelatedDataForProducts(filteredItems);

    // Get user's favourites using helper method
    const userFavourites = await this.getUserFavourites(userId);

    // Enhance products with related data
    const enhancedProducts = filteredItems.map((product) =>
      this.enhanceProductWithRelatedData(
        product,
        vendorLookup,
        promotionLookup,
        categoryLookup,
        subCategoryLookup,
        userFavourites
      )
    );

    // Group products by vendor using helper method
    const vendorProducts = this.groupProductsByVendor(enhancedProducts, vendorLookup);

    return {
      records: vendorProducts,
      pagination: {
        totalRecords: filterTotalRecords,
        page: filterPage,
        limit: filterPerpage,
        totalPages: Math.ceil(filterTotalRecords / filterPerpage) || 1,
      },
      appliedFilters: this.getAppliedFilters(filterDto),
    };
  }

  /**
   * Map vendor document to VendorInfoDto
   * @param vendor - Vendor document
   * @returns VendorInfoDto
   */
  private mapVendorToDto(vendor: any): VendorInfoDto {
    if (!vendor) {
      throw new NotFoundException('Vendor data is missing');
    }

    const plain = typeof vendor.toJSON === 'function' ? vendor.toJSON() : vendor;
    return {
      id: plain.id || plain._id?.toString() || '',
      title: plain.title || '',
      arabicTitle: plain.arabicTitle || '',
      description: plain.description,
      arabicDescription: plain.arabicDescription,
      avatarUrl: plain.avatarUrl,
      rating: plain.rating || 0,
      totalRatings: plain.totalRatings || 0,
      status: plain.status || 'UNKNOWN',
    };
  }

  /**
   * Map promotion document to PromotionInfoDto
   * @param promotion - Promotion document
   * @returns PromotionInfoDto
   */
  private mapPromotionToDto(promotion: any): PromotionInfoDto {
    const plain = typeof promotion.toJSON === 'function' ? promotion.toJSON() : promotion;
    return {
      promotionId: plain.id || plain._id.toString(),
      title: plain.title,
      arabicTitle: plain.arabicTitle,
      discountType: plain.discountType,
      discountValue: plain.discountValue,
      promotionStartAt: plain.promotionStartAt,
      promotionEndAt: plain.promotionEndAt,
      isActive: plain.isActive,
    };
  }

  /**
   * Build aggregation pipeline for discount filtering against promotion.discountValue and price filtering
   * @param filter - Base filter
   * @param sortOptions - Sort options
   * @param skip - Skip count
   * @param limit - Limit count
   * @param discountRange - Discount range for filtering against promotion.discountValue
   * @param priceRange - Price range for filtering against calculated discount prices
   * @returns Aggregation pipeline
   */
  private buildDiscountAggregationPipeline(
    filter: any,
    sortOptions: any,
    skip: number,
    limit: number,
    discountRange?: { minDiscount?: number; maxDiscount?: number },
    priceRange?: { minPrice?: number; maxPrice?: number }
  ): any[] {
    const pipeline: any[] = [
      // Step 1: Match products based on base filters (category, vendor, price, etc.)
      { $match: filter },

      // Step 2: Join with promotions collection to get promotion details
      {
        $lookup: {
          from: 'promotions',
          localField: 'promotionId',
          foreignField: '_id',
          as: 'promotion',
        },
      },

      // Step 3: Unwind promotion array (products can have 0 or 1 promotion)
      { $unwind: { path: '$promotion', preserveNullAndEmptyArrays: true } },
    ];

    // Step 4: Add calculated fields for discount price
    pipeline.push({
      $addFields: {
        calculatedDiscountPrice: {
          $cond: {
            if: {
              $and: [
                { $ne: ['$promotion', null] },
                { $eq: ['$promotion.isActive', true] },
                { $lte: ['$promotion.promotionStartAt', '$$NOW'] },
                { $gte: ['$promotion.promotionEndAt', '$$NOW'] },
              ],
            },
            then: {
              $multiply: [
                '$productPrice',
                { $divide: [{ $subtract: [100, '$promotion.discountValue'] }, 100] },
              ],
            },
            else: '$productPrice',
          },
        },
      },
    });

    // Step 5: Filter by discount value range and price range
    const matchStages = this.buildPriceAndDiscountMatchStages(discountRange, priceRange);
    pipeline.push(...matchStages);

    // Step 6: Apply sorting
    if (Object.keys(sortOptions).length > 0) {
      pipeline.push({ $sort: sortOptions });
    }

    // Step 7: Apply pagination
    pipeline.push({ $skip: skip });
    pipeline.push({ $limit: limit });

    return pipeline;
  }

  /**
   * Build match stages for both price and discount filtering
   * @param discountRange - Discount range object
   * @param priceRange - Price range object
   * @returns Array of match stages for aggregation
   */
  private buildPriceAndDiscountMatchStages(
    discountRange?: { minDiscount?: number; maxDiscount?: number },
    priceRange?: { minPrice?: number; maxPrice?: number }
  ): any[] {
    const matchStages: any[] = [];

    // Build discount filtering conditions
    const discountConditions: any = {};
    if (
      discountRange &&
      (discountRange.minDiscount !== undefined || discountRange.maxDiscount !== undefined)
    ) {
      // Ensure the product has an active promotion
      discountConditions.promotion = {
        $ne: null,
        $exists: true,
      };

      // Ensure the promotion is active
      discountConditions['promotion.isActive'] = true;

      // Build discount value range filter against promotion.discountValue
      const discountValueConditions: any = {};

      if (discountRange.minDiscount !== undefined) {
        discountValueConditions.$gte = discountRange.minDiscount;
      }

      if (discountRange.maxDiscount !== undefined) {
        discountValueConditions.$lte = discountRange.maxDiscount;
      }

      // Apply the discount value range filter to promotion.discountValue
      if (Object.keys(discountValueConditions).length > 0) {
        discountConditions['promotion.discountValue'] = discountValueConditions;
      }

      // Ensure promotion is within valid date range
      const now = new Date();
      discountConditions['promotion.promotionStartAt'] = { $lte: now };
      discountConditions['promotion.promotionEndAt'] = { $gte: now };
    }

    // Build price filtering conditions
    const priceConditions: any = {};
    if (priceRange && (priceRange.minPrice !== undefined || priceRange.maxPrice !== undefined)) {
      const priceFilter: any = {};

      if (priceRange.minPrice !== undefined) {
        priceFilter.$gte = priceRange.minPrice;
      }
      if (priceRange.maxPrice !== undefined) {
        priceFilter.$lte = priceRange.maxPrice;
      }

      // Filter by calculated discount price (which falls back to original price if no active promotion)
      priceConditions.calculatedDiscountPrice = priceFilter;
    }

    // Add match stages if conditions exist
    if (Object.keys(discountConditions).length > 0) {
      matchStages.push({ $match: discountConditions });
    }

    if (Object.keys(priceConditions).length > 0) {
      matchStages.push({ $match: priceConditions });
    }

    return matchStages;
  }

  /**
   * Build match stage for discount filtering against promotion.discountValue
   * @param discountRange - Discount range object
   * @returns Match stage for aggregation
   */
  private buildDiscountMatchStage(discountRange: {
    minDiscount?: number;
    maxDiscount?: number;
  }): any {
    const matchConditions: any = {};

    if (discountRange.minDiscount !== undefined || discountRange.maxDiscount !== undefined) {
      // Ensure the product has an active promotion
      matchConditions.promotion = {
        $ne: null,
        $exists: true,
      };

      // Ensure the promotion is active
      matchConditions['promotion.isActive'] = true;

      // Build discount value range filter against promotion.discountValue
      const discountValueConditions: any = {};

      if (discountRange.minDiscount !== undefined) {
        discountValueConditions.$gte = discountRange.minDiscount;
      }

      if (discountRange.maxDiscount !== undefined) {
        discountValueConditions.$lte = discountRange.maxDiscount;
      }

      // Apply the discount value range filter to promotion.discountValue
      if (Object.keys(discountValueConditions).length > 0) {
        matchConditions['promotion.discountValue'] = discountValueConditions;
      }

      // Ensure promotion is within valid date range
      const now = new Date();
      matchConditions['promotion.promotionStartAt'] = { $lte: now };
      matchConditions['promotion.promotionEndAt'] = { $gte: now };
    }

    return matchConditions;
  }

  /**
   * Get applied filters for response
   * @param filterDto - Filter DTO
   * @returns Object with applied filters
   */
  private getAppliedFilters(filterDto: FilterProductsDto) {
    const applied: any = {};
    if (filterDto.vendorId) applied.vendorId = filterDto.vendorId;
    if (filterDto.minPrice !== undefined) applied.minPrice = filterDto.minPrice;
    if (filterDto.maxPrice !== undefined) applied.maxPrice = filterDto.maxPrice;
    if (filterDto.minDiscount !== undefined) applied.minDiscount = filterDto.minDiscount;
    if (filterDto.maxDiscount !== undefined) applied.maxDiscount = filterDto.maxDiscount;
    if (filterDto.popularity) applied.popularity = filterDto.popularity;
    if (filterDto.categoryId) applied.categoryId = filterDto.categoryId;
    if (filterDto.subCategoryIds && filterDto.subCategoryIds.length > 0) {
      applied.subCategoryIds = filterDto.subCategoryIds;
    }
    if (filterDto.rating) applied.rating = filterDto.rating;
    if (filterDto.search && filterDto.search.trim() !== '') applied.search = filterDto.search;
    if (filterDto.promotionId) applied.promotionId = filterDto.promotionId;
    if (filterDto.isFeatured !== null && filterDto.isFeatured !== undefined)
      applied.isFeatured = filterDto.isFeatured;
    if (filterDto.productStatus !== null && filterDto.productStatus !== undefined)
      applied.productStatus = filterDto.productStatus;
    if (
      filterDto.isProductAvailableOnRedeemPurchase !== null &&
      filterDto.isProductAvailableOnRedeemPurchase !== undefined
    )
      applied.isProductAvailableOnRedeemPurchase = filterDto.isProductAvailableOnRedeemPurchase;

    return applied;
  }

  async findAllByVendorPaginated(vendorId: string, query?: any, userId?: string) {
    // Check if vendor exists
    const vendor = await this.vendorModel
      .findById(vendorId)
      .select('_id status')
      .lean()
      .exec();

    if (!vendor) {
      return {
        records: [],
        pagination: {
          totalRecords: 0,
          page: query && query.page && +query.page > 0 ? +query.page : 1,
          limit: query && query.perpage && +query.perpage > 0 ? +query.perpage : 10,
          totalPages: 1,
        },
      };
    }

    // If vendor status is PENDING, exclude products
    if (vendor.status === VendorStatus.PENDING) {
      return {
        records: [],
        pagination: {
          totalRecords: 0,
          page: query && query.page && +query.page > 0 ? +query.page : 1,
          limit: query && query.perpage && +query.perpage > 0 ? +query.perpage : 10,
          totalPages: 1,
        },
      };
    }

    // If vendor status is INACTIVE, update products and exclude them
    if (vendor.status === VendorStatus.INACTIVE) {
      await this.updateProductsForDeletedVendor(new Types.ObjectId(vendorId));
      return {
        records: [],
        pagination: {
          totalRecords: 0,
          page: query && query.page && +query.page > 0 ? +query.page : 1,
          limit: query && query.perpage && +query.perpage > 0 ? +query.perpage : 10,
          totalPages: 1,
        },
      };
    }

    // If vendor status is ACTIVE, update products to PENDING status
    if (vendor.status === VendorStatus.ACTIVE) {
      await this.updateProductsForActiveVendor(new Types.ObjectId(vendorId));
    }

    const filter: FilterQuery<ProductDocument> = {
      vendorId: new Types.ObjectId(vendorId),
      deletedAt: { $exists: false },
      isActive: true,
    } as any;
    const page = query && query.page && +query.page > 0 ? +query.page : 1;
    const perpage = query && query.perpage && +query.perpage > 0 ? +query.perpage : 10;
    const skip = (page - 1) * perpage;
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

    // Filter products by vendor status (exclude deleted/pending vendors)
    const filteredItems = await this.filterProductsByVendorStatus(items);

    if (filteredItems.length === 0) {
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

    // Fetch related data using helper method
    const { vendorLookup, promotionLookup, categoryLookup, subCategoryLookup } =
      await this.fetchRelatedDataForProducts(filteredItems);

    // Get user's favourites using helper method
    const userFavourites = await this.getUserFavourites(userId);

    // Enhance products with related data
    const enhancedProducts = filteredItems.map((product) =>
      this.enhanceProductWithRelatedData(
        product,
        vendorLookup,
        promotionLookup,
        categoryLookup,
        subCategoryLookup,
        userFavourites
      )
    );

    // Group products by vendor using helper method (same as findAll)
    const vendorProducts = this.groupProductsByVendor(enhancedProducts, vendorLookup);

    return {
      records: vendorProducts,
      pagination: {
        totalRecords: filteredItems.length,
        page,
        limit: perpage,
        totalPages: Math.ceil(filteredItems.length / perpage) || 1,
      },
    };
  }

  async findActiveProductsByVendorId(vendorId: string): Promise<ActiveVendorProductSummaryDto[]> {
    if (!Types.ObjectId.isValid(vendorId)) {
      throw new BadRequestException('Invalid vendorId supplied');
    }

    // Check if vendor exists
    const vendor = await this.vendorModel
      .findById(vendorId)
      .select('_id status')
      .lean()
      .exec();

    if (!vendor) {
      return [];
    }

    // If vendor status is PENDING, exclude products
    if (vendor.status === VendorStatus.PENDING) {
      return [];
    }

    // If vendor status is INACTIVE, update products and exclude them
    if (vendor.status === VendorStatus.INACTIVE) {
      await this.updateProductsForDeletedVendor(new Types.ObjectId(vendorId));
      return [];
    }

    // If vendor status is ACTIVE, update products to PENDING status
    if (vendor.status === VendorStatus.ACTIVE) {
      await this.updateProductsForActiveVendor(new Types.ObjectId(vendorId));
    }

    const filter: FilterQuery<ProductDocument> = {
      vendorId: new Types.ObjectId(vendorId),
      productStatus: ProductStatus.ACTIVE,
      isActive: true,
      deletedAt: { $exists: false },
    };

    const items = await this.productModel
      .find(filter)
      .sort({ createdAt: -1 })
      .lean({ virtuals: true })
      .exec();

    // Filter products by vendor status (should already be filtered, but double-check)
    const filteredItems = await this.filterProductsByVendorStatus(items);

    return filteredItems.map((product) => ({
      id: product.id || product._id?.toString() || '',
      vendorId: product.vendorId?.toString() || '',
      title: product.title,
      arabicTitle: product.arabicTitle,
    }));
  }

  async findActiveProductsByVendorIds(vendorIds: string[]): Promise<ActiveVendorProductSummaryDto[]> {
    // Validate all vendor IDs
    const validVendorIds = vendorIds.filter((id) => {
      if (!Types.ObjectId.isValid(id)) {
        return false;
      }
      return true;
    });

    if (validVendorIds.length === 0) {
      throw new BadRequestException('No valid vendorIds supplied');
    }

    // Check if vendors exist and get their statuses
    const vendors = await this.vendorModel
      .find({
        _id: { $in: validVendorIds.map((id) => new Types.ObjectId(id)) },
      })
      .select('_id status')
      .lean()
      .exec();

    if (vendors.length === 0) {
      return [];
    }
    const filter: FilterQuery<ProductDocument> = {
      vendorId: { $in: validVendorIds.map((id) => new Types.ObjectId(id)) },
      productStatus: 'active',
      isActive: true,
      deletedAt: { $exists: false },
    };

    const items = await this.productModel
      .find(filter)
      .sort({ createdAt: -1 })
      .lean({ virtuals: true })
      .exec();

    // Filter products by vendor status (should already be filtered, but double-check)
    const filteredItems = await this.filterProductsByVendorStatus(items);

    return filteredItems.map((product) => ({
      id: product.id || product._id?.toString() || '',
      vendorId: product.vendorId?.toString() || '',
      title: product.title,
      arabicTitle: product.arabicTitle,
    }));
  }

  /**
   * Get products by user ID (looks up vendor by userId, then gets products)
   * @param userId - User ID from JWT token
   * @param query - Query parameters for pagination
   * @returns Paginated products with enhanced data
   */
  async findAllByVendorPaginatedByUserId(userId: string, query?: any) {
    // First, find the vendor by userId
    const vendor = await this.vendorModel.findOne({ userId: new Types.ObjectId(userId) }).exec();

    if (!vendor) {
      throw new NotFoundException('Vendor profile not found for this user');
    }

    // Check if vendor is active (KYC approved)
    if (vendor.status !== 'active') {
      throw new ForbiddenException(
        'Vendor account is not active. Please complete KYC verification.'
      );
    }

    // Now get products using the vendor ID
    return this.findAllByVendorPaginated(vendor._id.toString(), query, userId);
  }

  async findAllAdminPaginated(query?: any, userId?: string) {
    const filter: FilterQuery<ProductDocument> = {
      deletedAt: { $exists: false },
    };
    const page = query && query.page && +query.page > 0 ? +query.page : 1;
    const perpage = query && query.perpage && +query.perpage > 0 ? +query.perpage : 10;
    const skip = (page - 1) * perpage;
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

    // Filter products by vendor status (exclude deleted/pending vendors)
    const filteredItems = await this.filterProductsByVendorStatus(items);

    if (filteredItems.length === 0) {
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

    // Fetch related data using helper method
    const { vendorLookup, promotionLookup, categoryLookup, subCategoryLookup } =
      await this.fetchRelatedDataForProducts(filteredItems);

    // Get user's favourites using helper method
    const userFavourites = await this.getUserFavourites(userId);

    // Enhance products with related data
    const enhancedProducts = filteredItems.map((product) =>
      this.enhanceProductWithRelatedData(
        product,
        vendorLookup,
        promotionLookup,
        categoryLookup,
        subCategoryLookup,
        userFavourites
      )
    );

    // Group products by vendor using helper method
    const vendorProducts = this.groupProductsByVendor(enhancedProducts, vendorLookup);

    return {
      records: vendorProducts,
      pagination: {
        totalRecords: filteredItems.length,
        page,
        limit: perpage,
        totalPages: Math.ceil(filteredItems.length / perpage) || 1,
      },
    };
  }

  async findOne(id: string, userId?: string) {
    const product = await this.productModel.findById(id).lean({ virtuals: true }).exec();
    if (!product || (product as any).deletedAt) throw new NotFoundException('Product not found');

    // Check vendor status
    const filteredProducts = await this.filterProductsByVendorStatus([product]);
    if (filteredProducts.length === 0) {
      throw new NotFoundException('Product not found or vendor is inactive');
    }

    // Fetch related data using helper method
    const { vendorLookup, promotionLookup, categoryLookup, subCategoryLookup } =
      await this.fetchRelatedDataForProducts(filteredProducts);
    // Get user's favourites using helper method
    const userFavourites = await this.getUserFavourites(userId);
    // Enhance product with related data using helper method
    const enhancedProduct = this.enhanceProductWithRelatedData(
      filteredProducts[0],
      vendorLookup,
      promotionLookup,
      categoryLookup,
      subCategoryLookup,
      userFavourites
    );
    // Embed vendor info and remove vendorId
    let vendor = null;
    const vendorDoc = vendorLookup.get(filteredProducts[0].vendorId?.toString());
    if (vendorDoc) {
      vendor = {
        id: vendorDoc._id?.toString() || vendorDoc.id || '',
        title: vendorDoc.title || '',
        avatarUrl: vendorDoc.avatarUrl || '',
        rating: vendorDoc.rating || 0,
      };
    }
    const { vendorId, ...rest } = enhancedProduct;
    return { ...rest, vendor };
  }

  async create(dto: CreateProductDto, userId: string, role: string | string[]) {
    let vendor: VendorDocument | null = null;

    // Normalize role (array → string)
    const normalizedRole = Array.isArray(role) ? role[0] : role;

    if (normalizedRole === 'admin' || normalizedRole === 'sub_admin') {
      // ✅ Admin must provide vendorId (vendor._id)
      if (!dto.vendorId) {
        throw new ForbiddenException('Admin must select vendor');
      }

      // Only allow product creation for ACTIVE vendors
      vendor = await this.vendorModel.findOne({
        _id: new Types.ObjectId(dto.vendorId),
        status: 'active', // Only allow if vendor is active
      });

      if (!vendor) {
        throw new NotFoundException('Active vendor not found ! Please Select the Active Vendor');
      }
    } else if (normalizedRole === 'vendor') {
      // ✅ Vendor can only create product for themselves
      vendor = await this.vendorModel.findOne({
        userId: new Types.ObjectId(userId),
        status: 'active', // Only allow if vendor is active
      });

      if (!vendor) {
        throw new ForbiddenException('Your vendor account is not active or not found');
      }
    } else {
      throw new ForbiddenException('You are not allowed to create products');
    }

    // ✅ Always attach vendorId from DB, never from request
    const product = await this.productModel.create({
      ...dto,
      onSale: false,
      userId: userId,
      vendorId: vendor._id,
      isActive: true, // Always true when creating
      productStatus: dto.productStatus, // Always pending when creating
    });

    // Create system notification for admin about new product addition
    try {
      await this.createAdminNotifications({
        notificationType: NotificationType.NEW_PRODUCT_ADDED,
        title: 'New Product Added',
        message: `New product "${dto.title}" has been added to the platform`,
        relatedProductId: product._id.toString(),
        relatedUserId: userId,
        metadata: {
          productTitle: dto.title,
          vendorId: vendor._id.toString(),
          vendorTitle: vendor.title || 'Unknown Vendor',
          productPrice: dto.productPrice || 0,
          currency: dto.currency || 'KWD',
          categoryId: dto.categoryId || null,
          createdBy: normalizedRole,
        },
        priority: NotificationPriority.NORMAL,
      });
    } catch (error) {
      this.logger.warn('Failed to create product addition notification:', error);
      // Don't fail the product creation if notifications fail
    }

    return product.toJSON();
  }

  async update(id: string, dto: UpdateProductDto) {
    let updatePayload: any = { ...dto };

    // Handle productStatus from frontend payload
    if (dto.productStatus !== undefined && dto.productStatus !== null) {
      updatePayload.productStatus = dto.productStatus;
    }

    const updated = await this.productModel
      .findByIdAndUpdate(id, { $set: updatePayload }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('Product not found');

    return updated.toJSON();
  }

  async remove(id: string) {
    const updated = await this.productModel
      .findByIdAndUpdate(id, { $set: { deletedAt: new Date() } }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('Product not found');
    return { success: true };
  }

  async bulkRemove(productIds: string[]) {
    const result = await this.productModel
      .updateMany({ _id: { $in: productIds } }, { $set: { isActive: false } })
      .exec();

    return {
      success: true,
      deletedCount: result.modifiedCount,
      totalRequested: productIds.length,
    };
  }

  async bulkRemoveForVendor(productIds: string[], userId: string) {
    // First, find the vendor by userId
    const vendor = await this.vendorModel
      .findOne({
        userId: new Types.ObjectId(userId),
        status: 'active',
      })
      .exec();

    if (!vendor) {
      throw new ForbiddenException('Vendor account not found or not active');
    }

    // Filter products to only include those belonging to the vendor
    const vendorProducts = await this.productModel
      .find({
        _id: { $in: productIds.map((id) => new Types.ObjectId(id)) },
        vendorId: vendor._id,
      })
      .select('_id')
      .exec();

    const vendorProductIds = vendorProducts.map((p) => p._id.toString());

    if (vendorProductIds.length === 0) {
      throw new ForbiddenException('No products found that belong to your vendor account');
    }

    // Delete only the vendor's products
    const result = await this.productModel
      .updateMany(
        { _id: { $in: vendorProductIds.map((id) => new Types.ObjectId(id)) } },
        { $set: { isActive: false } }
      )
      .exec();

    return {
      success: true,
      deletedCount: result.modifiedCount,
      totalRequested: productIds.length,
      vendorProductsFound: vendorProductIds.length,
    };
  }

  /**
   * Get vendors with their latest products (paginated) - OPTIMIZED
   * @param filters - Filter options including isFeatured, onSale, page, perpage
   * @param userId
   * @returns Paginated list of vendors with their products
   */
  async getVendorListing(
    filters: {
      isFeatured?: boolean | null;
      onSale?: boolean | null;
      page?: number;
      perpage?: number;
    },
    userId?: string
  ): Promise<{
    records: any[];
    pagination: {
      totalRecords: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  }> {
    try {
      const page = filters.page || 1;
      const perpage = filters.perpage || 4;
      const skip = (page - 1) * perpage;

      // Build optimized product filter query
      const productFilter: any = { deletedAt: { $exists: false }, productStatus: ProductStatus.ACTIVE };

      if (filters.isFeatured !== null && filters.isFeatured !== undefined) {
        productFilter.isFeatured = filters.isFeatured;
      }

      if (filters.onSale !== null && filters.onSale !== undefined) {
        productFilter.onSale = filters.onSale;
      }

      // Aggregation pipeline: group by vendor and collect all needed product fields
      const aggregationPipeline: any[] = [
        { $match: productFilter },
        {
          $group: {
            _id: '$vendorId',
            latestProducts: {
              $push: {
                id: '$_id',
                _id: '$_id',
                title: '$title',
                arabicTitle: '$arabicTitle',
                slug: '$slug',
                vendorId: '$vendorId',
                userId: '$userId',
                imageUrl: '$imageUrl',
                productImagesUrls: '$productImagesUrls',
                description: '$description',
                arabicDescription: '$arabicDescription',
                rating: '$rating',
                totalRatings: '$totalRatings',
                totalSumRatings: '$totalSumRatings',
                productQuantity: '$productQuantity',
                productMeasurementUnit: '$productMeasurementUnit',
                productPrice: '$productPrice',
                currency: '$currency',
                totalStock: '$totalStock',
                onSale: '$onSale',
                promotionId: '$promotionId',
                isFeatured: '$isFeatured',
                orderPurchaseRedeemGiftPoint: '$orderPurchaseRedeemGiftPoint',
                productPricingRedeemPoint: '$productPricingRedeemPoint',
                isProductAvailableOnRedeemPurchase: '$isProductAvailableOnRedeemPurchase',
                isPurchaseGivingRedeemGift: '$isPurchaseGivingRedeemGift',
                tags: '$tags',
                variants: '$variants',
                isActive: '$isActive',
                outOfStock: '$outOfStock',
                categoryId: '$categoryId',
                subCategoryId: '$subCategoryId',
                createdAt: '$createdAt',
                updatedAt: '$updatedAt',
              },
            },
            totalProducts: { $sum: 1 },
          },
        },
        {
          $addFields: {
            latestProducts: {
              $slice: [
                {
                  $sortArray: { input: '$latestProducts', sortBy: { createdAt: -1 } },
                },
                10,
              ],
            },
          },
        },
        {
          $lookup: {
            from: 'vendors',
            localField: '_id',
            foreignField: '_id',
            as: 'vendorInfo',
            pipeline: [
              {
                $project: {
                  title: 1,
                  arabicTitle: 1,
                  description: 1,
                  arabicDescription: 1,
                  avatarUrl: 1,
                  rating: 1,
                  totalRatings: 1,
                  totalSumRatings: 1,
                  status: 1,
                },
              },
            ],
          },
        },
        { $unwind: { path: '$vendorInfo', preserveNullAndEmptyArrays: false } },
        {
          $project: {
            _id: 0,
            id: '$_id',
            title: '$vendorInfo.title',
            arabicTitle: '$vendorInfo.arabicTitle',
            description: '$vendorInfo.description',
            arabicDescription: '$vendorInfo.arabicDescription',
            avatarUrl: '$vendorInfo.avatarUrl',
            rating: '$vendorInfo.rating',
            totalRatings: '$vendorInfo.totalRatings',
            totalSumRatings: '$vendorInfo.totalSumRatings',
            status: '$vendorInfo.status',
            relatedProducts: '$latestProducts',
            totalProducts: '$totalProducts',
          },
        },
        { $sort: { rating: -1, totalRatings: -1, id: 1 } },
      ];

      const totalVendorsPipeline = [
        { $match: productFilter },
        { $group: { _id: '$vendorId' } },
        { $count: 'total' },
      ];

      const [vendorsResult, totalCountResult] = await Promise.all([
        this.productModel.aggregate([...aggregationPipeline, { $skip: skip }, { $limit: perpage }]),
        this.productModel.aggregate(totalVendorsPipeline),
      ]);

      const totalVendors = totalCountResult[0]?.total || 0;
      const totalPages = Math.ceil(totalVendors / perpage) || 1;

      if (!vendorsResult || vendorsResult.length === 0) {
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

      // Filter vendors by status (exclude pending/inactive)
      const validVendors = vendorsResult.filter(
        (v: any) => v.status !== VendorStatus.PENDING && v.status !== VendorStatus.INACTIVE
      );

      if (validVendors.length === 0) {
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

      // Filter products by vendor status
      const allProductsFromValidVendors = validVendors.flatMap((v: any) => v.relatedProducts || []);
      const filteredProducts = await this.filterProductsByVendorStatus(allProductsFromValidVendors);

      // Re-fetch related data for filtered products
      const { vendorLookup: filteredVendorLookup, promotionLookup: filteredPromotionLookup, categoryLookup: filteredCategoryLookup, subCategoryLookup: filteredSubCategoryLookup } =
        await this.fetchRelatedDataForProducts(filteredProducts);

      // Get favourites for user (optional)
      const userFavourites = await this.getUserFavourites(userId);

      // Group filtered products by vendor
      const productsByVendor = new Map<string, any[]>();
      for (const product of filteredProducts) {
        const vendorId = product.vendorId?.toString();
        if (vendorId) {
          if (!productsByVendor.has(vendorId)) {
            productsByVendor.set(vendorId, []);
          }
          productsByVendor.get(vendorId)!.push(product);
        }
      }

      // Enhance products with related data and null-safe defaults
      const vendorsWithProducts = validVendors
        .map((v: any) => {
          const vendorId = v.id?.toString();
          const vendorProducts = productsByVendor.get(vendorId) || [];

          if (vendorProducts.length === 0) {
            return null; // Skip vendors with no valid products
          }

          const productsWithExtras = vendorProducts.map((product: unknown) =>
            this.enhanceProductWithRelatedData(
              product,
              filteredVendorLookup,
              filteredPromotionLookup,
              filteredCategoryLookup,
              filteredSubCategoryLookup,
              userFavourites
            )
          );

          return {
            vendor: {
              id: v.id?.toString() || '',
              title: v.title || '',
              arabicTitle: v.arabicTitle || '',
              description: v.description ?? '',
              arabicDescription: v.arabicDescription ?? '',
              avatarUrl: v.avatarUrl || '',
              rating: v.rating ?? 0,
              totalRatings: v.totalRatings ?? 0,
              totalSumRatings: v.totalSumRatings ?? 0,
              status: v.status ?? 'UNKNOWN',
            },
            relatedProducts: productsWithExtras,
          };
        })
        .filter((v) => v !== null);

      return {
        records: vendorsWithProducts,
        pagination: {
          totalRecords: vendorsWithProducts.length,
          page,
          limit: perpage,
          totalPages: Math.ceil(vendorsWithProducts.length / perpage) || 1,
        },
      };
    } catch (error) {
      console.error('getVendorListing error:', error);
      throw new BadRequestException('Failed to fetch vendor listing');
    }
  }
}
