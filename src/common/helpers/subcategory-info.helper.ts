import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SubCategory } from '../../subcategories/schemas/subcategory.schema';

export interface SubCategoryInfo {
  id: string;
  title: string;
  description?: string;
  arabicTitle?: string;
  arabicDescription?: string;
  categoryId: string;
  slug?: string;
  isActive: boolean;
  sortOrder: number;
  metadata?: Record<string, string>;
}

@Injectable()
export class SubCategoryInfoHelper {
  constructor(
    @InjectModel(SubCategory.name) private readonly subCategoryModel: Model<SubCategory>
  ) {}

  /**
   * Get subcategory information by subcategory ID
   * @param subCategoryId - The subcategory ID to fetch information for
   * @returns Promise<SubCategoryInfo | null> - Subcategory information or null if not found
   */
  async getSubCategoryInfo(subCategoryId: string): Promise<SubCategoryInfo | null> {
    try {
      const subCategory = await this.subCategoryModel
        .findById(subCategoryId)
        .lean({ virtuals: true })
        .exec();

      if (!subCategory) {
        return null;
      }

      return {
        id: subCategory.id || subCategory._id?.toString() || '',
        title: subCategory.title,
        description: subCategory.description,
        arabicTitle: subCategory.arabicTitle,
        arabicDescription: subCategory.arabicDescription,
        categoryId: subCategory.categoryId?.toString() || '',
        slug: subCategory.slug,
        isActive: subCategory.isActive,
        sortOrder: subCategory.sortOrder,
        metadata: subCategory.metadata,
      };
    } catch (error) {
      console.error('Error fetching subcategory info:', error);
      return null;
    }
  }

  /**
   * Append subcategory information to a response object
   * @param response - The response object to append subcategory info to
   * @param subCategoryId - The subcategory ID to fetch information for
   * @returns Promise<any> - Response object with subcategoryInfo appended
   */
  async appendSubCategoryInfoToResponse(response: any, subCategoryId: string): Promise<any> {
    const subCategoryInfo = await this.getSubCategoryInfo(subCategoryId);

    return {
      ...response,
      subcategoryInfo: subCategoryInfo,
    };
  }

  /**
   * Append subcategory information to multiple response objects
   * @param responses - Array of response objects to append subcategory info to
   * @param subCategoryIdField - The field name that contains the subcategory ID in each response
   * @returns Promise<any[]> - Array of response objects with subcategoryInfo appended
   */
  async appendSubCategoryInfoToMultipleResponses(
    responses: any[],
    subCategoryIdField: string = 'subCategoryId'
  ): Promise<any[]> {
    const subCategoryIds = responses
      .map((response) => response[subCategoryIdField])
      .filter((id, index, self) => id && self.indexOf(id) === index); // Get unique subcategory IDs

    const subCategoryInfoMap = new Map<string, SubCategoryInfo | null>();

    // Fetch all subcategory information in parallel
    const subCategoryInfoPromises = subCategoryIds.map(async (subCategoryId) => {
      const subCategoryInfo = await this.getSubCategoryInfo(subCategoryId);
      subCategoryInfoMap.set(subCategoryId, subCategoryInfo);
    });

    await Promise.all(subCategoryInfoPromises);

    // Append subcategory information to each response
    return responses.map((response) => ({
      ...response,
      subcategoryInfo: subCategoryInfoMap.get(response[subCategoryIdField]) || null,
    }));
  }
}
