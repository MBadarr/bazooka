import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types, isValidObjectId } from 'mongoose';
import { Review, ReviewDocument } from './schemas/review.schema';
import { CreateReviewDto } from './dto/create-review.dto';
import { Product, ProductDocument } from '../products/schemas/product.schema';

interface ReviewWithUserProfile {
  _id: Types.ObjectId;
  userId: {
    _id: Types.ObjectId;
    phoneE164?: string;
    email?: string;
    roles: string[];
    profile: {
      fullName?: string;
      avatarUrl?: string;
    } | null;
  };
  productId: {
    _id: Types.ObjectId;
    title: string;
  };
  orderId: Types.ObjectId;
  comments: string;
  rating: number;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class ReviewsService {
  constructor(
    @InjectModel(Review.name)
    private readonly reviewModel: Model<ReviewDocument>,
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>
  ) {}

  async create(createReviewDto: CreateReviewDto): Promise<Review> {
    const userIdObj = new Types.ObjectId(createReviewDto.userId);
    const productIdObj = new Types.ObjectId(createReviewDto.productId);
    const orderIdObj = new Types.ObjectId(createReviewDto.orderId);

    // Explicit check for existing review
    const existingReview = await this.reviewModel.findOne({
      userId: userIdObj,
      productId: productIdObj,
      orderId: orderIdObj,
    });

    if (existingReview) {
      throw new BadRequestException('You have already reviewed this product for this order');
    }

    // Create new review
    const review = new this.reviewModel({
      userId: userIdObj,
      productId: productIdObj,
      orderId: orderIdObj,
      comments: createReviewDto.comments,
      rating: createReviewDto.rating,
    });

    try {
      const savedReview = await review.save();

      // Update product rating statistics
      await this.updateProductRatingStats(createReviewDto.productId, createReviewDto.rating);

      return savedReview;
    } catch (error: unknown) {
      // Handle MongoDB duplicate key error (E11000) as backup
      if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
        throw new BadRequestException('You have already reviewed this product for this order');
      }
      throw error;
    }
  }

  private async updateProductRatingStats(productId: string, newRating: number): Promise<void> {
    const product = await this.productModel.findById(productId);

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // Update rating statistics
    product.totalRatings += 1;
    product.totalSumRatings += newRating;
    product.rating = product.totalSumRatings / product.totalRatings;

    await product.save();
  }

  async findAll(): Promise<Review[]> {
    return this.reviewModel
      .find()
      .populate('userId', 'name email')
      .populate('productId', 'title')
      .exec();
  }

  async findByProduct(productId: string): Promise<ReviewWithUserProfile[]> {
    if (!isValidObjectId(productId)) {
      throw new Error('Invalid productId');
    }

    return this.reviewModel
      .aggregate([
        {
          $match: { productId: new Types.ObjectId(productId) },
        },
        {
          $lookup: {
            from: 'users',
            localField: 'userId',
            foreignField: '_id',
            as: 'user',
          },
        },
        {
          $lookup: {
            from: 'profiles',
            localField: 'userId',
            foreignField: 'userId',
            as: 'profile',
          },
        },
        {
          $lookup: {
            from: 'products',
            localField: 'productId',
            foreignField: '_id',
            as: 'product',
          },
        },
        {
          $addFields: {
            userId: {
              $mergeObjects: [
                { $arrayElemAt: ['$user', 0] },
                {
                  profile: {
                    $cond: {
                      if: { $gt: [{ $size: '$profile' }, 0] },
                      then: {
                        fullName: { $arrayElemAt: ['$profile.fullName', 0] },
                        avatarUrl: { $arrayElemAt: ['$profile.avatarUrl', 0] },
                      },
                      else: null,
                    },
                  },
                },
              ],
            },
            productId: { $arrayElemAt: ['$product', 0] },
          },
        },
        {
          $project: {
            user: 0,
            profile: 0,
            product: 0,
            'userId.passwordHash': 0,
          },
        },
      ])
      .exec();
  }
}
