import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Vendor, VendorDocument } from '../../vendors/schemas/vendor.schema';

export interface VendorInfo {
  id: string;
  userId: string;
  title: string;
  arabicTitle: string;
  description?: string;
  arabicDescription?: string;
  avatarUrl?: string;
  rating: number;
  totalRatings: number;
  totalSumRatings: number;
  contactNum?: string;
  contactEmail?: string;
  businessAddress?: string;
  minimumOrderAmount?: number;
  status: string;
  isFeatured?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

@Injectable()
export class VendorInfoHelper {
  constructor(@InjectModel(Vendor.name) private readonly vendorModel: Model<VendorDocument>) {}

  /**
   * Get vendor information by vendor ID
   * @param vendorId - The vendor ID to fetch information for
   * @returns Promise<VendorInfo | null> - Vendor information or null if not found
   */
  async getVendorInfo(vendorId: string): Promise<VendorInfo | null> {
    try {
      const vendor = await this.vendorModel.findById(vendorId).lean({ virtuals: true }).exec();

      if (!vendor) {
        return null;
      }

      return {
        id: vendor.id || vendor._id?.toString() || '',
        userId: vendor.userId?.toString() || '',
        title: vendor.title,
        arabicTitle: vendor.arabicTitle,
        description: vendor.description,
        arabicDescription: vendor.arabicDescription,
        avatarUrl: vendor.avatarUrl,
        contactNum: vendor.contactNum,
        contactEmail: vendor.contactEmail,
        businessAddress: vendor.businessAddress,
        minimumOrderAmount: vendor.minimumOrderAmount,
        rating: vendor.rating,
        totalRatings: vendor.totalRatings ?? 0,
        totalSumRatings: vendor.totalSumRatings ?? 0,
        status: vendor.status,
        isFeatured: vendor.isFeatured ?? false,
        createdAt: (vendor as any).createdAt,
        updatedAt: (vendor as any).updatedAt,
      };
    } catch (error) {
      console.error('Error fetching vendor info:', error);
      return null;
    }
  }

  /**
   * Append vendor information to a response object
   * @param response - The response object to append vendor info to
   * @param vendorId - The vendor ID to fetch information for
   * @returns Promise<any> - Response object with vendorInfo appended
   */
  async appendVendorInfoToResponse(response: any, vendorId: string): Promise<any> {
    const vendorInfo = await this.getVendorInfo(vendorId);

    return {
      ...response,
      vendorInfo: vendorInfo,
    };
  }

  /**
   * Append vendor information to multiple response objects
   * @param responses - Array of response objects to append vendor info to
   * @param vendorIdField - The field name that contains the vendor ID in each response
   * @returns Promise<any[]> - Array of response objects with vendorInfo appended
   */
  async appendVendorInfoToMultipleResponses(
    responses: any[],
    vendorIdField: string = 'vendorId'
  ): Promise<any[]> {
    const vendorIds = responses
      .map((response) => response[vendorIdField])
      .filter((id, index, self) => id && self.indexOf(id) === index); // Get unique vendor IDs

    const vendorInfoMap = new Map<string, VendorInfo | null>();

    // Fetch all vendor information in parallel
    const vendorInfoPromises = vendorIds.map(async (vendorId) => {
      const vendorInfo = await this.getVendorInfo(vendorId);
      vendorInfoMap.set(vendorId, vendorInfo);
    });

    await Promise.all(vendorInfoPromises);

    // Append vendor information to each response
    return responses.map((response) => ({
      ...response,
      vendorInfo: vendorInfoMap.get(response[vendorIdField]) || null,
    }));
  }
}
