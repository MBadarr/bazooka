import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Coupon, CouponDocument } from '../schemas/coupon.schema';
import { ValidationCartItem } from '../interfaces/coupon-usage.interfaces';

export interface CategoryEligibilityResult {
  isEligible: boolean;
  eligibleItems: ValidationCartItem[];
  ineligibleItems: ValidationCartItem[];
  totalEligibleAmount: number;
  categorySpecificDiscounts: CategoryDiscountApplication[];
}

export interface CategoryDiscountApplication {
  categoryId: string;
  discount: number;
  discountType: 'percentage' | 'fixed';
  applicableAmount: number;
  calculatedDiscount: number;
}

export interface ProductCategoryInfo {
  productId: string;
  categoryId?: string;
  subcategoryId?: string;
  vendorId: string;
  categoryPath?: string[]; // Full category hierarchy
}

@Injectable()
export class CategoryValidationUtils {
  constructor(
    @InjectModel(Coupon.name)
    private readonly couponModel: Model<CouponDocument>
  ) {}

  /**
   * Check if products in cart are eligible based on category restrictions
   */
  async isProductEligibleByCategories(
    coupon: CouponDocument,
    cartItems: ValidationCartItem[],
    productCategoryMap?: Map<string, ProductCategoryInfo>
  ): Promise<CategoryEligibilityResult> {
    // If no category eligibility is set, all items are eligible
    if (
      !coupon.categoryEligibility ||
      (coupon.applicableCategories.length === 0 &&
        coupon.excludedCategories.length === 0 &&
        coupon.applicableSubcategories.length === 0)
    ) {
      return {
        isEligible: true,
        eligibleItems: cartItems,
        ineligibleItems: [],
        totalEligibleAmount: cartItems.reduce((sum, item) => sum + item.totalPrice, 0),
        categorySpecificDiscounts: [],
      };
    }

    const eligibleItems: ValidationCartItem[] = [];
    const ineligibleItems: ValidationCartItem[] = [];
    const categoryDiscountApplications: CategoryDiscountApplication[] = [];

    // Process each cart item
    for (const item of cartItems) {
      const productInfo = productCategoryMap?.get(item.productId) || {
        productId: item.productId,
        categoryId: item.categoryId,
        subcategoryId: item.subcategoryId,
        vendorId: item.vendorId,
      };

      const eligibility = this.checkItemCategoryEligibility(coupon, productInfo);

      if (eligibility.isEligible) {
        eligibleItems.push(item);
      } else {
        ineligibleItems.push(item);
      }
    }

    // Calculate category-specific discounts
    if (coupon.categoryDiscounts && coupon.categoryDiscounts.length > 0) {
      categoryDiscountApplications.push(
        ...this.calculateCategorySpecificDiscounts(coupon, eligibleItems, productCategoryMap)
      );
    }

    const totalEligibleAmount = eligibleItems.reduce((sum, item) => sum + item.totalPrice, 0);

    return {
      isEligible: eligibleItems.length > 0,
      eligibleItems,
      ineligibleItems,
      totalEligibleAmount,
      categorySpecificDiscounts: categoryDiscountApplications,
    };
  }

  /**
   * Calculate discount amount considering category-specific rules
   */
  async calculateCategoryDiscount(
    coupon: CouponDocument,
    eligibilityResult: CategoryEligibilityResult,
    baseDiscountAmount: number
  ): Promise<{
    totalDiscount: number;
    categoryDiscounts: CategoryDiscountApplication[];
    baseDiscount: number;
  }> {
    let totalDiscount = baseDiscountAmount;
    const categoryDiscounts = eligibilityResult.categorySpecificDiscounts;

    // If there are category-specific discounts, apply them instead of base discount
    if (categoryDiscounts.length > 0) {
      totalDiscount = categoryDiscounts.reduce(
        (sum, discount) => sum + discount.calculatedDiscount,
        0
      );

      return {
        totalDiscount,
        categoryDiscounts,
        baseDiscount: 0,
      };
    }

    // Apply base discount to eligible items only
    if (
      eligibilityResult.eligibleItems.length > 0 &&
      eligibilityResult.eligibleItems.length <
        eligibilityResult.eligibleItems.length + eligibilityResult.ineligibleItems.length
    ) {
      // Proportional discount based on eligible items
      const eligibleRatio =
        eligibilityResult.totalEligibleAmount /
        (eligibilityResult.totalEligibleAmount +
          eligibilityResult.ineligibleItems.reduce((sum, item) => sum + item.totalPrice, 0));

      totalDiscount = baseDiscountAmount * eligibleRatio;
    }

    return {
      totalDiscount,
      categoryDiscounts: [],
      baseDiscount: totalDiscount,
    };
  }

  /**
   * Get all products that would be eligible for a coupon
   */
  async getEligibleProducts(
    couponCode: string,
    allProducts: ProductCategoryInfo[]
  ): Promise<{
    eligibleProducts: ProductCategoryInfo[];
    ineligibleProducts: ProductCategoryInfo[];
    eligibilityRules: string[];
  }> {
    const coupon = await this.couponModel.findOne({
      code: couponCode.toUpperCase(),
      isActive: true,
      deletedAt: { $exists: false },
    });

    if (!coupon) {
      return {
        eligibleProducts: [],
        ineligibleProducts: allProducts,
        eligibilityRules: ['Coupon not found or inactive'],
      };
    }

    const eligibleProducts: ProductCategoryInfo[] = [];
    const ineligibleProducts: ProductCategoryInfo[] = [];
    const eligibilityRules: string[] = [];

    // Build eligibility rules description
    if (!coupon.categoryEligibility) {
      eligibilityRules.push('No category restrictions');
      return {
        eligibleProducts: allProducts,
        ineligibleProducts: [],
        eligibilityRules,
      };
    }

    if (coupon.applicableCategories.length > 0) {
      eligibilityRules.push(
        `Applicable categories: ${coupon.applicableCategories.length} specified`
      );
    }

    if (coupon.excludedCategories.length > 0) {
      eligibilityRules.push(`Excluded categories: ${coupon.excludedCategories.length} specified`);
    }

    if (coupon.applicableSubcategories.length > 0) {
      eligibilityRules.push(
        `Applicable subcategories: ${coupon.applicableSubcategories.length} specified`
      );
    }

    if (coupon.applicableProducts.length > 0) {
      eligibilityRules.push(`Specific products: ${coupon.applicableProducts.length} allowed`);
    }

    if (coupon.applicableVendors.length > 0) {
      eligibilityRules.push(`Specific vendors: ${coupon.applicableVendors.length} allowed`);
    }

    // Check each product
    for (const product of allProducts) {
      const eligibility = this.checkItemCategoryEligibility(coupon, product);

      if (eligibility.isEligible) {
        eligibleProducts.push(product);
      } else {
        ineligibleProducts.push(product);
      }
    }

    return {
      eligibleProducts,
      ineligibleProducts,
      eligibilityRules,
    };
  }

  /**
   * Validate category hierarchy and relationships
   */
  validateCategoryHierarchy(
    applicableCategories: string[],
    excludedCategories: string[],
    applicableSubcategories: string[]
  ): { isValid: boolean; errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Check for conflicts between applicable and excluded categories
    const categoryConflicts = applicableCategories.filter((cat) =>
      excludedCategories.includes(cat)
    );

    if (categoryConflicts.length > 0) {
      errors.push(
        `Categories cannot be both applicable and excluded: ${categoryConflicts.join(', ')}`
      );
    }

    // Validate ObjectId format
    const allCategoryIds = [
      ...applicableCategories,
      ...excludedCategories,
      ...applicableSubcategories,
    ];
    const invalidIds = allCategoryIds.filter((id) => !Types.ObjectId.isValid(id));

    if (invalidIds.length > 0) {
      errors.push(`Invalid ObjectId format: ${invalidIds.join(', ')}`);
    }

    // Warning for overly restrictive rules
    if (applicableCategories.length > 0 && applicableSubcategories.length > 0) {
      warnings.push('Both category and subcategory restrictions may be overly restrictive');
    }

    if (excludedCategories.length > applicableCategories.length * 2) {
      warnings.push('More categories excluded than included - consider inverting the logic');
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Get category-based usage statistics
   */
  async getCategoryUsageStatistics(
    couponCode: string,
    timeframe?: { from: Date; to: Date }
  ): Promise<{
    totalUsage: number;
    categoryBreakdown: Array<{
      categoryId: string;
      usageCount: number;
      totalDiscount: number;
      averageDiscount: number;
    }>;
    subcategoryBreakdown: Array<{
      subcategoryId: string;
      categoryId: string;
      usageCount: number;
      totalDiscount: number;
    }>;
  }> {
    // This would require integration with the usage history model
    // For now, return a mock structure
    return {
      totalUsage: 0,
      categoryBreakdown: [],
      subcategoryBreakdown: [],
    };
  }

  // === PRIVATE HELPER METHODS ===

  private checkItemCategoryEligibility(
    coupon: CouponDocument,
    productInfo: ProductCategoryInfo
  ): { isEligible: boolean; reason?: string } {
    // Check specific product eligibility first
    if (coupon.applicableProducts.length > 0) {
      const isProductAllowed = coupon.applicableProducts.some(
        (pid) => pid.toString() === productInfo.productId
      );
      if (!isProductAllowed) {
        return { isEligible: false, reason: 'Product not in applicable products list' };
      }
    }

    // Check vendor eligibility
    if (coupon.applicableVendors.length > 0) {
      const isVendorAllowed = coupon.applicableVendors.some(
        (vid) => vid.toString() === productInfo.vendorId
      );
      if (!isVendorAllowed) {
        return { isEligible: false, reason: 'Vendor not in applicable vendors list' };
      }
    }

    // Check excluded categories first
    if (coupon.excludedCategories.length > 0 && productInfo.categoryId) {
      const isExcluded = coupon.excludedCategories.some(
        (cid) => cid.toString() === productInfo.categoryId
      );
      if (isExcluded) {
        return { isEligible: false, reason: 'Product category is excluded' };
      }
    }

    // Check applicable categories
    if (coupon.applicableCategories.length > 0) {
      if (!productInfo.categoryId) {
        return { isEligible: false, reason: 'Product has no category information' };
      }

      const isCategoryAllowed = coupon.applicableCategories.some(
        (cid) => cid.toString() === productInfo.categoryId
      );
      if (!isCategoryAllowed) {
        return { isEligible: false, reason: 'Product category not in applicable categories' };
      }
    }

    // Check applicable subcategories
    if (coupon.applicableSubcategories.length > 0) {
      if (!productInfo.subcategoryId) {
        return { isEligible: false, reason: 'Product has no subcategory information' };
      }

      const isSubcategoryAllowed = coupon.applicableSubcategories.some(
        (scid) => scid.toString() === productInfo.subcategoryId
      );
      if (!isSubcategoryAllowed) {
        return { isEligible: false, reason: 'Product subcategory not in applicable subcategories' };
      }
    }

    return { isEligible: true };
  }

  private calculateCategorySpecificDiscounts(
    coupon: CouponDocument,
    eligibleItems: ValidationCartItem[],
    productCategoryMap?: Map<string, ProductCategoryInfo>
  ): CategoryDiscountApplication[] {
    const applications: CategoryDiscountApplication[] = [];

    if (!coupon.categoryDiscounts || coupon.categoryDiscounts.length === 0) {
      return applications;
    }

    // Group items by category
    const itemsByCategory = new Map<string, ValidationCartItem[]>();

    for (const item of eligibleItems) {
      const productInfo = productCategoryMap?.get(item.productId);
      const categoryId = productInfo?.categoryId || item.categoryId;

      if (categoryId) {
        if (!itemsByCategory.has(categoryId)) {
          itemsByCategory.set(categoryId, []);
        }
        itemsByCategory.get(categoryId)!.push(item);
      }
    }

    // Apply category-specific discounts
    for (const categoryDiscount of coupon.categoryDiscounts) {
      const categoryId = categoryDiscount.categoryId.toString();
      const categoryItems = itemsByCategory.get(categoryId);

      if (categoryItems && categoryItems.length > 0) {
        const applicableAmount = categoryItems.reduce((sum, item) => sum + item.totalPrice, 0);
        let calculatedDiscount = 0;

        if (categoryDiscount.discountType === 'percentage') {
          calculatedDiscount = (applicableAmount * categoryDiscount.discount) / 100;
        } else {
          calculatedDiscount = Math.min(categoryDiscount.discount, applicableAmount);
        }

        applications.push({
          categoryId,
          discount: categoryDiscount.discount,
          discountType: categoryDiscount.discountType,
          applicableAmount,
          calculatedDiscount,
        });
      }
    }

    return applications;
  }

  /**
   * Check if a category is a parent/child of another category
   */
  private async isCategoryRelated(
    categoryId1: string,
    categoryId2: string,
    categoryHierarchy?: Map<string, string[]>
  ): Promise<boolean> {
    // This would require integration with category service
    // For now, return false (assuming no relationship checking)
    return false;
  }

  /**
   * Get full category path for a product
   */
  private async getCategoryPath(productId: string, categoryService?: any): Promise<string[]> {
    // This would require integration with category/product services
    // Return empty array for now
    return [];
  }
}
