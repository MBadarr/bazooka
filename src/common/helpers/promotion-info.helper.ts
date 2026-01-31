import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Promotion, PromotionDocument } from '../../promotions/schemas/promotions.schema';

export interface PromotionInfo {
  id: string;
  title: string;
  arabicTitle?: string;
  description?: string;
  arabicDescription?: string;
  userId?: string;
  vendorId: string;
  discountType: string;
  discountValue: number;
  targets?: any[];
  stackable: boolean;
  minOrderAmountCents?: number;
  priority: number;
  promotionStartAt: Date;
  promotionEndAt: Date;
  isActive: boolean;
  promotionType: string;
  metadata?: Record<string, string>;
  deletedAt?: Date;
}

@Injectable()
export class PromotionInfoHelper {
  constructor(
    @InjectModel(Promotion.name) private readonly promotionModel: Model<PromotionDocument>
  ) {}

  /**
   * Get promotion information by promotion ID
   * @param promotionId - The promotion ID to fetch information for
   * @returns Promise<PromotionInfo | null> - Promotion information or null if not found
   */
  async getPromotionInfo(promotionId: string): Promise<PromotionInfo | null> {
    try {
      const promotion = await this.promotionModel
        .findById(promotionId)
        .lean({ virtuals: true })
        .exec();

      if (!promotion) {
        return null;
      }

      return {
        id: promotion.id || promotion._id?.toString() || '',
        title: promotion.title,
        arabicTitle: promotion.arabicTitle,
        description: promotion.description,
        arabicDescription: promotion.arabicDescription,
        userId: promotion.userId,
        vendorId: promotion.vendorId,
        discountType: promotion.discountType,
        discountValue: promotion.discountValue,
        targets: promotion.targets,
        stackable: promotion.stackable ?? false,
        minOrderAmountCents: promotion.minOrderAmountCents,
        priority: promotion.priority,
        promotionStartAt: promotion.promotionStartAt,
        promotionEndAt: promotion.promotionEndAt,
        isActive: promotion.isActive,
        promotionType: promotion.promotionType,
        metadata: promotion.metadata,
        deletedAt: promotion.deletedAt,
      };
    } catch (error) {
      console.error('Error fetching promotion info:', error);
      return null;
    }
  }

  /**
   * Append promotion information to a response object
   * @param response - The response object to append promotion info to
   * @param promotionId - The promotion ID to fetch information for
   * @returns Promise<any> - Response object with promotionInfo appended
   */
  async appendPromotionInfoToResponse(response: any, promotionId: string): Promise<any> {
    const promotionInfo = await this.getPromotionInfo(promotionId);

    return {
      ...response,
      promotionInfo: promotionInfo,
    };
  }

  /**
   * Append promotion information to multiple response objects
   * @param responses - Array of response objects to append promotion info to
   * @param promotionIdField - The field name that contains the promotion ID in each response
   * @returns Promise<any[]> - Array of response objects with promotionInfo appended
   */
  async appendPromotionInfoToMultipleResponses(
    responses: any[],
    promotionIdField: string = 'promotionId'
  ): Promise<any[]> {
    const promotionIds = responses
      .map((response) => response[promotionIdField])
      .filter((id, index, self) => id && self.indexOf(id) === index); // Get unique promotion IDs

    const promotionInfoMap = new Map<string, PromotionInfo | null>();

    // Fetch all promotion information in parallel
    const promotionInfoPromises = promotionIds.map(async (promotionId) => {
      const promotionInfo = await this.getPromotionInfo(promotionId);
      promotionInfoMap.set(promotionId, promotionInfo);
    });

    await Promise.all(promotionInfoPromises);

    // Append promotion information to each response
    return responses.map((response) => ({
      ...response,
      promotionInfo: promotionInfoMap.get(response[promotionIdField]) || null,
    }));
  }
}
