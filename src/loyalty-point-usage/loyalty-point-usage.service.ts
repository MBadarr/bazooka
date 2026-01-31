import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { LoyaltyPurchased } from './schema/loyalty-purchased.schema';
import { LoyaltyPointsProduct } from '../loyalty/schema/loyalty-points-products.schema';
import { UserPoints } from '../loyalty/schema/user-points.schema';
import { UserPointsHistory } from '../loyalty/schema/points-transaction.schema';
import { PurchaseLoyaltyPointsDto } from './dto/purchase-loyalty-points.dto';

@Injectable()
export class LoyaltyPointUsageService {
  constructor(
    @InjectModel(LoyaltyPurchased.name)
    private loyaltyPurchasedModel: Model<LoyaltyPurchased>,
    @InjectModel(LoyaltyPointsProduct.name)
    private loyaltyPointsProductModel: Model<LoyaltyPointsProduct>,
    @InjectModel(UserPoints.name)
    private userPointsModel: Model<UserPoints>,
    @InjectModel(UserPointsHistory.name)
    private userPointsHistoryModel: Model<UserPointsHistory>
  ) {}

  async purchaseLoyaltyPoints(purchaseDto: PurchaseLoyaltyPointsDto) {
    const { userId, transactionId, loyaltyPointsProductId } = purchaseDto;

    // Validate loyalty points product exists
    const loyaltyProduct = await this.loyaltyPointsProductModel.findById(loyaltyPointsProductId);
    if (!loyaltyProduct) {
      throw new NotFoundException('Loyalty points product not found');
    }

    if (!loyaltyProduct.isActive) {
      throw new BadRequestException('Loyalty points product is not active');
    }

    // Check if transaction already exists
    const existingPurchase = await this.loyaltyPurchasedModel.findOne({ transactionId });
    if (existingPurchase) {
      throw new BadRequestException('Transaction already processed');
    }

    // Create loyalty purchase record
    const loyaltyPurchase = new this.loyaltyPurchasedModel({
      userId,
      transactionId,
      loyaltyPointsProductId,
      points: loyaltyProduct.points,
      amount: loyaltyProduct.amount,
      status: 'completed',
    });

    await loyaltyPurchase.save();

    // Update user points and maintain history
    await this.updateUserPoints(userId, loyaltyProduct.points, loyaltyProduct.description);

    return {
      success: true,
      message: 'Loyalty points purchased successfully',
      data: {
        purchaseId: loyaltyPurchase._id,
        points: loyaltyProduct.points,
        amount: loyaltyProduct.amount,
      },
    };
  }

  private async updateUserPoints(userId: string, points: number, description?: string) {
    // Find or create user points record
    let userPoints = await this.userPointsModel.findOne({ userId });

    if (!userPoints) {
      userPoints = new this.userPointsModel({
        userId,
        totalPoints: points,
        totalEarned: 0,
        totalRedeemed: 0,
        totalPurchased: points,
      });
    } else {
      userPoints.totalPoints += points;
      userPoints.totalPurchased += points;
    }

    await userPoints.save();

    // Create history record
    const historyRecord = new this.userPointsHistoryModel({
      userId,
      type: 'purchased',
      points,
      description: description || 'Loyalty points purchased',
    });

    await historyRecord.save();
  }
}
