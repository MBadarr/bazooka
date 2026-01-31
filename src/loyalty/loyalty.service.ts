import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { UserPointsHistory } from './schema/points-transaction.schema';
import { UserPoints } from './schema/user-points.schema';

@Injectable()
export class UserPointsService {
  constructor(
    @InjectModel(UserPoints.name) private userPointsModel: Model<UserPoints>,
    @InjectModel(UserPointsHistory.name) private userPointsHistoryModel: Model<UserPointsHistory>
  ) {}

  async getUserTransaction(userId: string) {
    // CHECK IF USER DATA EXISTS
    let userData = await this.userPointsModel.findOne({ userId });

    if (!userData) {
      userData = await this.userPointsModel.create({
        userId,
        totalPoints: 0,
        totalEarned: 0,
        totalRedeemed: 0,
        totalPurchased: 0,
      });
    }

    // FETCH ACTUAL TRANSACTION HISTORY FROM DATABASE
    const transactionHistory = await this.userPointsHistoryModel
      .find({ userId })
      .sort({ createdAt: -1 }) // Sort by newest first
      .lean();

    // TRANSFORM TRANSACTION HISTORY TO MATCH EXPECTED FORMAT
    const formattedHistory = transactionHistory.map((transaction) => ({
      type: transaction.type.charAt(0).toUpperCase() + transaction.type.slice(1), // Capitalize first letter
      points: transaction.points,
      date: transaction.createdAt || new Date(),
      description: transaction.description || `${transaction.type} ${transaction.points} points`,
    }));

    // RETURN FINAL RESPONSE
    return {
      success: true,
      message: 'Data Fetch Successfully',
      data: [
        {
          userId: userData.userId,
          availableBalance: userData.totalPoints,
          totalEarned: userData.totalEarned,
          totalRedeemed: userData.totalRedeemed,
          totalPurchased: userData.totalPurchased,
          transactionHistory: formattedHistory,
        },
      ],
    };
  }

  /**
   * Add points to user when order is delivered
   * @param userId - User ID
   * @param points - Points to add
   * @param orderId - Order ID for description
   */
  async addPointsForOrderDelivery(userId: string, points: number, orderId: string) {
    if (points <= 0) {
      return; // Skip if no points to add
    }

    // Find or create user points record
    let userPoints = await this.userPointsModel.findOne({ userId });

    if (!userPoints) {
      userPoints = await this.userPointsModel.create({
        userId,
        totalPoints: points,
        totalEarned: points,
        totalRedeemed: 0,
        totalPurchased: 0,
      });
    } else {
      // Update existing record
      await this.userPointsModel.updateOne(
        { userId },
        {
          $inc: {
            totalPoints: points,
            totalEarned: points,
          },
        }
      );
    }

    // Add to transaction history
    await this.userPointsHistoryModel.create({
      userId,
      type: 'earned',
      points,
      description: `Earned ${points} points from order ${orderId} delivery`,
    });

    return {
      success: true,
      pointsAdded: points,
    };
  }
}
