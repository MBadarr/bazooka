import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Vendor, VendorDocument, VendorStatus } from './schemas/vendor.schema';
import { CreateVendorDto } from './dto/create-vendor.dto';
import { UpdateVendorDto } from './dto/update-vendor.dto';
import { PublicVendorDto } from './dto/public-vendor.dto';
import { ActiveVendorSummaryDto } from './dto/active-vendor-summary.dto';
import { Kyc, KycDocument, KycStatus } from '../kyc/schemas/kyc.schema';
import { KycDocuments, KycDocumentsDocument } from '../kyc-documents/schemas/kyc-documents.schema';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import { UserInfoHelper } from '../common/helpers/user-info.helper';

@Injectable()
export class VendorsService {
  constructor(
    @InjectModel(Vendor.name) private readonly vendorModel: Model<VendorDocument>,
    @InjectModel(Kyc.name) private readonly kycModel: Model<KycDocument>,
    @InjectModel(KycDocuments.name) private readonly kycDocumentsModel: Model<KycDocumentsDocument>,
    @InjectModel(Product.name) private readonly productModel: Model<ProductDocument>,
    private readonly userInfoHelper: UserInfoHelper
  ) {}

  async create(dto: CreateVendorDto, userId: string): Promise<any> {
    const vendorExists = await this.vendorModel.findOne({ userId }).select('_id').lean().exec();
    if (vendorExists) {
      throw new BadRequestException('Vendor already exists for this user');
    }

    // Check if kyc_id is already used by another vendor
    if (dto.kyc_id) {
      const kycExists = await this.vendorModel
        .findOne({ kyc_id: dto.kyc_id })
        .select('_id')
        .lean()
        .exec();
      if (kycExists) {
        throw new BadRequestException('This KYC ID is already associated with another vendor');
      }
    }

    const created = await this.vendorModel.create({
      ...dto,
      userId,
      // Defaults for Arabic fields if not provided
      arabicTitle: (dto as any).arabicTitle ?? dto.title,
      arabicDescription: (dto as any).arabicDescription ?? dto.description,
      status: 'pending',
    } as any);

    const vendorData = this.toPublic(created);
    return this.userInfoHelper.appendUserInfoToResponse(vendorData, userId);
  }

  async findAll(): Promise<any[]> {
    const docs = await this.vendorModel
      .find()
      .sort({ createdAt: -1 })
      .lean({ virtuals: true })
      .exec();

    const vendorData = docs.map(this.toPublic);
    return this.userInfoHelper.appendUserInfoToMultipleResponses(vendorData, 'userId');
  }

  async findActiveVendorSummaries(): Promise<ActiveVendorSummaryDto[]> {
    const docs = await this.vendorModel
      .find({ status: VendorStatus.ACTIVE })
      .select({ _id: 1, title: 1, arabicTitle: 1 })
      .sort({ title: 1 })
      .lean()
      .exec();

    return docs.map((doc) => ({
      id: doc.id ?? doc._id?.toString?.() ?? '',
      title: doc.title,
      arabicTitle: doc.arabicTitle,
    }));
  }

  /**
   * Get vendor profile by user ID (for authenticated vendor)
   * @param userId - User ID from JWT token
   * @returns Vendor profile with user information
   */
  async getMyProfile(userId: string): Promise<any> {
    const vendor = await this.vendorModel.findOne({ userId }).lean({ virtuals: true }).exec();

    if (!vendor) {
      throw new NotFoundException('Vendor profile not found');
    }

    const vendorData = this.toPublic(vendor);
    return this.userInfoHelper.appendUserInfoToResponse(vendorData, userId);
  }

  async update(id: string, dto: UpdateVendorDto): Promise<any> {
    const current = await this.vendorModel.findById(id).exec();
    if (!current) throw new NotFoundException('Vendor not found');

    // Check if kyc_id is being changed to one that's already used by another vendor
    if (dto.kyc_id && dto.kyc_id !== current.kyc_id?.toString()) {
      const kycExists = await this.vendorModel
        .findOne({
          kyc_id: dto.kyc_id,
          _id: { $ne: id },
        })
        .select('_id')
        .lean()
        .exec();
      if (kycExists) {
        throw new BadRequestException('This KYC ID is already associated with another vendor');
      }
    }

    // Handle status transition rules
    if (dto.status && current.status === VendorStatus.ACTIVE) {
      if (dto.status === VendorStatus.PENDING || dto.status === VendorStatus.REJECTED) {
        throw new BadRequestException('Cannot change status from ACTIVE to PENDING or REJECTED');
      }
    }

    // If trying to set vendor status to ACTIVE, check KYC status first
    if (dto.status === VendorStatus.ACTIVE) {
      const kycRecord = await this.kycModel.findOne({ vendorId: id }).exec();
      if (!kycRecord) {
        throw new BadRequestException('Cannot activate vendor without KYC record');
      }
      if (kycRecord.status !== KycStatus.APPROVED) {
        throw new BadRequestException(
          'Cannot activate vendor with pending or rejected KYC. KYC must be approved first.'
        );
      }
    }

    const updated = await this.vendorModel
      .findByIdAndUpdate(id, { $set: dto }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('Vendor not found');

    // If status is set to SUSPENDED or INACTIVE, cascade to products only
    if (dto.status === VendorStatus.SUSPENDED || dto.status === VendorStatus.INACTIVE) {
      await this.productModel
        .updateMany({ vendorId: updated._id }, { $set: { isActive: false } })
        .exec();
    }

    const vendorData = this.toPublic(updated);
    return this.userInfoHelper.appendUserInfoToResponse(vendorData, updated.userId.toString());
  }

  /**
   * Update vendor featured status (Admin/Sub Admin only)
   * @param id - Vendor ID
   * @param isFeatured - Featured status (true or false)
   * @returns Updated vendor with user information
   */
  async updateFeaturedStatus(id: string, isFeatured: boolean): Promise<any> {
    const vendor = await this.vendorModel.findById(id).exec();
    if (!vendor) {
      throw new NotFoundException('Vendor not found');
    }

    const updated = await this.vendorModel
      .findByIdAndUpdate(id, { $set: { isFeatured } }, { new: true })
      .exec();

    if (!updated) {
      throw new NotFoundException('Vendor not found');
    }

    const vendorData = this.toPublic(updated);
    return this.userInfoHelper.appendUserInfoToResponse(vendorData, updated.userId.toString());
  }

  /**
   * Stores complete business profile data in the vendors table.
   */
  async saveBusinessProfile(dto: CreateVendorDto, userId: string): Promise<any> {
    // Check if vendor exists for this user
    const existingVendor = await this.vendorModel.findOne({ userId }).exec();

    if (existingVendor) {
      // If updating existing vendor, check if kyc_id is being changed to one that's already used
      if (dto.kyc_id && dto.kyc_id !== existingVendor.kyc_id?.toString()) {
        const kycExists = await this.vendorModel
          .findOne({
            kyc_id: dto.kyc_id,
            _id: { $ne: existingVendor._id },
          })
          .select('_id')
          .lean()
          .exec();
        if (kycExists) {
          throw new BadRequestException('This KYC ID is already associated with another vendor');
        }
      }

      // Update existing vendor
      const updatedVendor = await this.vendorModel
        .findOneAndUpdate(
          { userId },
          {
            $set: {
              title: dto.title,
              arabicTitle: dto.arabicTitle,
              description: dto.description,
              arabicDescription: dto.arabicDescription,
              avatarUrl: dto.avatarUrl,
              contactEmail: dto.contactEmail,
              contactNum: dto.contactNum,
              businessAddress: dto.businessAddress,
              minimumOrderAmount: dto.minimumOrderAmount,
              businessCategories: dto.businessCategories,
              businessHours: dto.businessHours,
              kyc_id: dto.kyc_id,
            },
          },
          { new: true }
        )
        .lean({ virtuals: true })
        .exec();

      if (!updatedVendor) {
        throw new NotFoundException('Vendor not found after update');
      }

      const vendorData = this.toPublic(updatedVendor);
      return this.userInfoHelper.appendUserInfoToResponse(vendorData, userId);
    } else {
      // Check if kyc_id is already used by another vendor before creating new vendor
      if (dto.kyc_id) {
        const kycExists = await this.vendorModel
          .findOne({ kyc_id: dto.kyc_id })
          .select('_id')
          .lean()
          .exec();
        if (kycExists) {
          throw new BadRequestException('This KYC ID is already associated with another vendor');
        }
      }

      // Create new vendor record
      const createdVendor = await this.vendorModel.create({
        userId,
        kyc_id: dto.kyc_id,
        title: dto.title,
        arabicTitle: dto.arabicTitle,
        description: dto.description,
        arabicDescription: dto.arabicDescription,
        avatarUrl: dto.avatarUrl,
        contactEmail: dto.contactEmail,
        contactNum: dto.contactNum,
        businessAddress: dto.businessAddress,
        minimumOrderAmount: dto.minimumOrderAmount,
        businessCategories: dto.businessCategories,
        businessHours: dto.businessHours,
        rating: 0,
        totalRatings: 0,
        totalSumRatings: 0,
        status: VendorStatus.PENDING,
      });

      const vendorData = this.toPublic(createdVendor);
      return this.userInfoHelper.appendUserInfoToResponse(vendorData, userId);
    }
  }

  async getCompleteBusinessByKycId(kycId: string, userId: string): Promise<any> {
    // Validate MongoDB ObjectId format
    if (!kycId.match(/^[0-9a-fA-F]{24}$/)) {
      throw new BadRequestException(
        `Invalid kyc_id format: "${kycId}". Must be a valid 24-character hexadecimal string.`
      );
    }

    // Find KYC record and verify ownership
    const kyc = await this.kycModel.findById(kycId).lean().exec();
    if (!kyc) {
      throw new NotFoundException('KYC record not found');
    }

    // Verify the KYC belongs to the requesting user
    if (kyc.userId.toString() !== userId) {
      throw new ForbiddenException('You can only access your own KYC records');
    }

    // Find vendor by userId
    const vendor = await this.vendorModel.findOne({ userId }).lean().exec();
    if (!vendor) {
      return {
        success: true,
        message: 'Vendor profile not found',
        data: [],
      };
    }

    // Return only the vendor object with user info
    const vendorData = this.toPublic(vendor);
    return this.userInfoHelper.appendUserInfoToResponse(vendorData, userId);
  }

  // async updateCompleteBusinessByKycId(
  //   kycId: string,
  //   dto: CreateVendorDto,
  //   userId: string
  // ): Promise<any> {
  //   // Validate MongoDB ObjectId format
  //   if (!kycId.match(/^[0-9a-fA-F]{24}$/)) {
  //     throw new BadRequestException(
  //       `Invalid kyc_id format: "${kycId}". Must be a valid 24-character hexadecimal string.`
  //     );
  //   }

  //   // Find KYC record and verify ownership
  //   const kyc = await this.kycModel.findById(kycId).exec();
  //   if (!kyc) {
  //     throw new NotFoundException('KYC record not found');
  //   }

  //   // Verify the KYC belongs to the requesting user
  //   if (kyc.userId.toString() !== userId) {
  //     throw new ForbiddenException('You can only update your own KYC records');
  //   }

  //   // Find vendor by userId
  //   const vendor = await this.vendorModel.findOne({ userId }).exec();
  //   if (!vendor) {
  //     throw new NotFoundException('Vendor profile not found');
  //   }

  //   // Update vendor with complete business information
  //   await this.vendorModel
  //     .findByIdAndUpdate(vendor._id, {
  //       $set: {
  //         title: dto.title,
  //         arabicTitle: dto.arabicTitle,
  //         description: dto.description,
  //         arabicDescription: dto.arabicDescription,
  //         avatarUrl: dto.avatarUrl,
  //         contactEmail: dto.contactEmail,
  //         contactNum: dto.contactNum,
  //         // Additional fields can be added to vendor schema if needed
  //         // businessAddress: dto.businessAddress,
  //         // minimumOrderAmount: dto.minimumOrderAmount,
  //         // businessCategories: dto.businessCategories,
  //         businessHours: dto.businessHours,
  //       },
  //     })
  //     .exec();

  //   // Update KYC record with new information
  //   await this.kycModel
  //     .findByIdAndUpdate(kycId, {
  //       $set: {
  //         title: dto.title,
  //         arabicTitle: dto.arabicTitle,
  //         comments: dto.description, // Using description as comments
  //         arabicComments: dto.arabicDescription,
  //         // Reset status to pending for re-verification when vendor updates
  //         status: KycStatus.PENDING,
  //       },
  //     })
  //     .exec();

  //   // Get updated vendor
  //   const updatedVendor = await this.vendorModel.findById(vendor._id).lean().exec();

  //   // Get updated KYC
  //   const updatedKyc = await this.kycModel.findById(kycId).lean().exec();
  //   if (!updatedKyc) {
  //     throw new NotFoundException('KYC record not found after update');
  //   }

  //   // Get KYC documents for this KYC
  //   const kycDocuments = await this.kycDocumentsModel
  //     .find({ kyc_id: kycId })
  //     .populate('admin_kyc_id')
  //     .lean({ virtuals: true })
  //     .exec();

  //   // Get user info
  //   const userInfo = await this.userInfoHelper.getUserInfo(userId);

  //   return {
  //     vendor: this.toPublic(updatedVendor),
  //     kyc: {
  //       id: updatedKyc._id?.toString(),
  //       userId: updatedKyc.userId?.toString(),
  //       title: updatedKyc.title,
  //       arabicTitle: updatedKyc.arabicTitle,
  //       comments: updatedKyc.comments,
  //       arabicComments: updatedKyc.arabicComments,
  //       urls: updatedKyc.urls,
  //       status: updatedKyc.status,
  //       createdAt: (updatedKyc as any).createdAt,
  //       updatedAt: (updatedKyc as any).updatedAt,
  //     },
  //     kycDocuments: kycDocuments.map((doc) => ({
  //       id: doc._id?.toString(),
  //       userId: doc.userId?.toString(),
  //       admin_kyc_id: doc.admin_kyc_id,
  //       kyc_id: doc.kyc_id?.toString(),
  //       documents_urls: doc.documents_urls,
  //       vendor_comments: doc.vendor_comments,
  //       admin_comments: doc.admin_comments,
  //       status: doc.status,
  //       createdAt: (doc as any).createdAt,
  //       updatedAt: (doc as any).updatedAt,
  //     })),
  //     userInfo,
  //   };
  // }

  async remove(id: string): Promise<{ success: boolean }> {
    // Soft delete: set status to INACTIVE
    const vendor = await this.vendorModel
      .findByIdAndUpdate(id, { $set: { status: 'inactive' } }, { new: true })
      .exec();
    if (!vendor) throw new NotFoundException('Vendor not found');

    // Do NOT cascade to KYC (leave KYC status unchanged)

    // Cascade: set all related products to isActive: false
    await this.productModel
      .updateMany({ vendorId: vendor._id }, { $set: { isActive: false } })
      .exec();

    return { success: true };
  }

  toPublic(doc: VendorDocument | any): PublicVendorDto {
    const plain = doc.toJSON ? doc.toJSON() : doc;
    return {
      id: plain.id || plain._id?.toString?.() || '',
      userId: plain.userId?.toString?.() || '',
      title: plain.title,
      arabicTitle: plain.arabicTitle,
      avatarUrl: plain.avatarUrl,
      description: plain.description,
      arabicDescription: plain.arabicDescription,
      rating: plain.rating,
      totalRatings: plain.totalRatings ?? 0,
      totalSumRatings: plain.totalSumRatings ?? 0,
      status: plain.status,
      contactNum: plain.contactNum,
      contactEmail: plain.contactEmail,
      businessAddress: plain.businessAddress,
      minimumOrderAmount: plain.minimumOrderAmount,
      businessCategories: plain.businessCategories,
      kyc_id: plain.kyc_id,
      businessHours: plain.businessHours,
      isFeatured: plain.isFeatured ?? false,
    };
  }
}
