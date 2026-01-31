import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Category } from '../../categories/schemas/category.schema';

export interface CategoryInfo {
  id: string;
  title: string;
  description?: string;
  arabicTitle?: string;
  arabicDescription?: string;
  iconUrl?: string;
  slug?: string;
  isActive: boolean;
  sortOrder: number;
  metadata?: Record<string, string>;
}

@Injectable()
export class CategoryInfoHelper {
  constructor(@InjectModel(Category.name) private readonly categoryModel: Model<Category>) {}

  /**
   * Get category information by category ID
   * @param categoryId - The category ID to fetch information for
   * @returns Promise<CategoryInfo | null> - Category information or null if not found
   */
  async getCategoryInfo(categoryId: string): Promise<CategoryInfo | null> {
    try {
      const category = await this.categoryModel
        .findById(categoryId)
        .lean({ virtuals: true })
        .exec();

      if (!category) {
        return null;
      }

      return {
        id: category.id || category._id?.toString() || '',
        title: category.title,
        description: category.description,
        arabicTitle: category.arabicTitle,
        arabicDescription: category.arabicDescription,
        iconUrl: category.iconUrl,
        slug: category.slug,
        isActive: category.isActive,
        sortOrder: category.sortOrder,
        metadata: category.metadata,
      };
    } catch (error) {
      console.error('Error fetching category info:', error);
      return null;
    }
  }

  /**
   * Append category information to a response object
   * @param response - The response object to append category info to
   * @param categoryId - The category ID to fetch information for
   * @returns Promise<any> - Response object with categoryInfo appended
   */
  async appendCategoryInfoToResponse(response: any, categoryId: string): Promise<any> {
    const categoryInfo = await this.getCategoryInfo(categoryId);

    return {
      ...response,
      categoryInfo: categoryInfo,
    };
  }

  /**
   * Append category information to multiple response objects
   * @param responses - Array of response objects to append category info to
   * @param categoryIdField - The field name that contains the category ID in each response
   * @returns Promise<any[]> - Array of response objects with categoryInfo appended
   */
  async appendCategoryInfoToMultipleResponses(
    responses: any[],
    categoryIdField: string = 'categoryId'
  ): Promise<any[]> {
    const categoryIds = responses
      .map((response) => response[categoryIdField])
      .filter((id, index, self) => id && self.indexOf(id) === index); // Get unique category IDs

    const categoryInfoMap = new Map<string, CategoryInfo | null>();

    // Fetch all category information in parallel
    const categoryInfoPromises = categoryIds.map(async (categoryId) => {
      const categoryInfo = await this.getCategoryInfo(categoryId);
      categoryInfoMap.set(categoryId, categoryInfo);
    });

    await Promise.all(categoryInfoPromises);

    // Append category information to each response
    return responses.map((response) => ({
      ...response,
      categoryInfo: categoryInfoMap.get(response[categoryIdField]) || null,
    }));
  }
}
