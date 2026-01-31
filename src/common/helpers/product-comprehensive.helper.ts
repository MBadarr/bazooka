import { Injectable } from '@nestjs/common';
import { VendorInfoHelper } from './vendor-info.helper';
import { UserInfoHelper } from './user-info.helper';
import { CategoryInfoHelper } from './category-info.helper';
import { SubCategoryInfoHelper } from './subcategory-info.helper';
import { PromotionInfoHelper } from './promotion-info.helper';

@Injectable()
export class ProductComprehensiveHelper {
  constructor(
    private readonly vendorInfoHelper: VendorInfoHelper,
    private readonly userInfoHelper: UserInfoHelper,
    private readonly categoryInfoHelper: CategoryInfoHelper,
    private readonly subCategoryInfoHelper: SubCategoryInfoHelper,
    private readonly promotionInfoHelper: PromotionInfoHelper
  ) {}

  /**
   * Append all related information to a single product response
   * @param response - The product response object
   * @returns Promise<any> - Response object with all related info appended
   */
  async appendAllInfoToProduct(response: any): Promise<any> {
    const [vendorInfo, userInfo, categoryInfo, subCategoryInfo, promotionInfo] = await Promise.all([
      response.vendorId
        ? this.vendorInfoHelper.getVendorInfo(response.vendorId)
        : Promise.resolve(null),
      response.userId ? this.userInfoHelper.getUserInfo(response.userId) : Promise.resolve(null),
      response.categoryId
        ? this.categoryInfoHelper.getCategoryInfo(response.categoryId)
        : Promise.resolve(null),
      response.subCategoryId
        ? this.subCategoryInfoHelper.getSubCategoryInfo(response.subCategoryId)
        : Promise.resolve(null),
      response.promotionId
        ? this.promotionInfoHelper.getPromotionInfo(response.promotionId)
        : Promise.resolve(null),
    ]);

    return {
      ...response,
      vendorInfo,
      userInfo,
      categoryInfo,
      subcategoryInfo: subCategoryInfo,
      promotionInfo,
    };
  }

  /**
   * Append all related information to multiple product responses
   * @param responses - Array of product response objects
   * @returns Promise<any[]> - Array of response objects with all related info appended
   */
  async appendAllInfoToMultipleProducts(responses: any[]): Promise<any[]> {
    // Get unique IDs for each type
    const vendorIds = responses
      .map((response) => response.vendorId)
      .filter((id, index, self) => id && self.indexOf(id) === index);

    const userIds = responses
      .map((response) => response.userId)
      .filter((id, index, self) => id && self.indexOf(id) === index);

    const categoryIds = responses
      .map((response) => response.categoryId)
      .filter((id, index, self) => id && self.indexOf(id) === index);

    const subCategoryIds = responses
      .map((response) => response.subCategoryId)
      .filter((id, index, self) => id && self.indexOf(id) === index);

    const promotionIds = responses
      .map((response) => response.promotionId)
      .filter((id, index, self) => id && self.indexOf(id) === index);

    // Fetch all information in parallel
    const [vendorInfoMap, userInfoMap, categoryInfoMap, subCategoryInfoMap, promotionInfoMap] =
      await Promise.all([
        this.vendorInfoHelper.appendVendorInfoToMultipleResponses(responses, 'vendorId'),
        this.userInfoHelper.appendUserInfoToMultipleResponses(responses, 'userId'),
        this.categoryInfoHelper.appendCategoryInfoToMultipleResponses(responses, 'categoryId'),
        this.subCategoryInfoHelper.appendSubCategoryInfoToMultipleResponses(
          responses,
          'subCategoryId'
        ),
        this.promotionInfoHelper.appendPromotionInfoToMultipleResponses(responses, 'promotionId'),
      ]);

    // Combine all information
    return responses.map((response, index) => ({
      ...response,
      vendorInfo: vendorInfoMap[index]?.vendorInfo || null,
      userInfo: userInfoMap[index]?.userInfo || null,
      categoryInfo: categoryInfoMap[index]?.categoryInfo || null,
      subcategoryInfo: subCategoryInfoMap[index]?.subcategoryInfo || null,
      promotionInfo: promotionInfoMap[index]?.promotionInfo || null,
    }));
  }
}
