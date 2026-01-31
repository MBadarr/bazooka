import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../../users/schemas/user.schema';

export interface UserInfo {
  id: string;
  roles: string[];
  phoneE164?: string;
  phoneVerifiedAt?: Date;
  email?: string;
  emailVerifiedAt?: Date;
  status: string;
  lastLoginAt?: Date;
  metadata?: Record<string, string>;
  registrationType: string;
}

@Injectable()
export class UserInfoHelper {
  constructor(@InjectModel(User.name) private readonly userModel: Model<UserDocument>) {}

  /**
   * Get user information by user ID
   * @param userId - The user ID to fetch information for
   * @returns Promise<UserInfo | null> - User information or null if not found
   */
  async getUserInfo(userId: string): Promise<UserInfo | null> {
    try {
      const user = await this.userModel.findById(userId).lean({ virtuals: true }).exec();

      if (!user) {
        return null;
      }

      return {
        id: user.id || user._id?.toString() || '',
        roles: user.roles || [],
        phoneE164: user.phoneE164,
        phoneVerifiedAt: user.phoneVerifiedAt,
        email: user.email,
        emailVerifiedAt: user.emailVerifiedAt,
        status: user.status,
        lastLoginAt: user.lastLoginAt,
        metadata: user.metadata,
        registrationType: user.registrationType,
      };
    } catch (error) {
      console.error('Error fetching user info:', error);
      return null;
    }
  }

  /**
   * Append user information to a response object
   * @param response - The response object to append user info to
   * @param userId - The user ID to fetch information for
   * @returns Promise<any> - Response object with userInfo appended
   */
  async appendUserInfoToResponse(response: any, userId: string): Promise<any> {
    const userInfo = await this.getUserInfo(userId);

    return {
      ...response,
      userInfo: userInfo,
    };
  }

  /**
   * Append user information to multiple response objects
   * @param responses - Array of response objects to append user info to
   * @param userIdField - The field name that contains the user ID in each response
   * @returns Promise<any[]> - Array of response objects with userInfo appended
   */
  async appendUserInfoToMultipleResponses(
    responses: any[],
    userIdField: string = 'userId'
  ): Promise<any[]> {
    const userIds = responses
      .map((response) => response[userIdField])
      .filter((id, index, self) => id && self.indexOf(id) === index); // Get unique user IDs

    const userInfoMap = new Map<string, UserInfo | null>();

    // Fetch all user information in parallel
    const userInfoPromises = userIds.map(async (userId) => {
      const userInfo = await this.getUserInfo(userId);
      userInfoMap.set(userId, userInfo);
    });

    await Promise.all(userInfoPromises);

    // Append user information to each response
    return responses.map((response) => ({
      ...response,
      userInfo: userInfoMap.get(response[userIdField]) || null,
    }));
  }
}
