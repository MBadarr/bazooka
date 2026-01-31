import { Injectable } from '@nestjs/common';
import { CouponUsageLimitExceededException } from '../exceptions/coupon-usage-limit-exceeded.exception';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  UsageValidationResult,
  UsageValidationContext,
  FraudAnalysis,
  FraudFlag,
  FraudFlagType,
  SuspiciousPattern,
} from '../interfaces/coupon-usage.interfaces';
import {
  CouponUsageHistory,
  CouponUsageHistoryDocument,
  UsageStatus,
  FraudRisk,
} from '../schemas/coupon-usage-history.schema';
import { Coupon, CouponDocument } from '../schemas/coupon.schema';

@Injectable()
export class CouponUsageValidationUtils {
  constructor(
    @InjectModel(CouponUsageHistory.name)
    private readonly usageHistoryModel: Model<CouponUsageHistoryDocument>,
    @InjectModel(Coupon.name)
    private readonly couponModel: Model<CouponDocument>
  ) {}

  /**
   * Comprehensive validation of coupon usage with fraud detection
   */
  async validateUserCouponUsage(context: UsageValidationContext): Promise<UsageValidationResult> {
    try {
      // Get coupon details
      const coupon = await this.couponModel.findOne({
        code: context.couponCode.toUpperCase(),
        isActive: true,
        deletedAt: { $exists: false },
      });

      if (!coupon) {
        return {
          isValid: false,
          reason: 'Coupon not found or inactive',
          riskLevel: FraudRisk.LOW,
          fraudScore: 0,
        };
      }

      // Check basic validity (dates, usage limits)
      const basicValidation = await this.checkBasicCouponValidity(coupon, context);
      if (!basicValidation.isValid) {
        return basicValidation;
      }

      // Check user-specific limits and cooldowns
      const userValidation = await this.checkUserSpecificLimits(coupon, context);
      if (!userValidation.isValid) {
        return userValidation;
      }

      // Perform fraud detection
      const fraudAnalysis = await this.performBasicFraudCheck(context);

      // Check if fraud score is too high
      if (fraudAnalysis.shouldBlock) {
        return {
          isValid: false,
          reason: 'Transaction blocked due to fraud risk',
          riskLevel: fraudAnalysis.risk,
          fraudScore: fraudAnalysis.score,
          fraudWarnings: fraudAnalysis.flags.map((f) => f.description),
        };
      }

      // Get remaining usage info
      const remainingUsage = await this.getRemainingUsage(coupon, context);
      const nextAllowedUsage = await this.getNextAllowedUsage(coupon, context);

      return {
        isValid: true,
        remainingUsage,
        nextAllowedUsage,
        riskLevel: fraudAnalysis.risk,
        fraudScore: fraudAnalysis.score,
        fraudWarnings: fraudAnalysis.requiresReview
          ? fraudAnalysis.flags.map((f) => f.description)
          : undefined,
      };
    } catch (error) {
      console.error('Error validating coupon usage:', error);
      return {
        isValid: false,
        reason: 'Internal validation error',
        riskLevel: FraudRisk.MEDIUM,
        fraudScore: 50,
      };
    }
  }

  /**
   * Perform comprehensive fraud detection analysis
   */
  async performBasicFraudCheck(context: UsageValidationContext): Promise<FraudAnalysis> {
    const flags: FraudFlag[] = [];
    let totalScore = 0;

    // Check for rapid usage patterns
    const rapidUsageFlag = await this.checkRapidUsage(context);
    if (rapidUsageFlag) {
      flags.push(rapidUsageFlag);
      totalScore += rapidUsageFlag.score;
    }

    // Check for multiple IP addresses
    const multipleIPFlag = await this.checkMultipleIPs(context);
    if (multipleIPFlag) {
      flags.push(multipleIPFlag);
      totalScore += multipleIPFlag.score;
    }

    // Check for unusual geolocation
    const geoLocationFlag = await this.checkUnusualLocation(context);
    if (geoLocationFlag) {
      flags.push(geoLocationFlag);
      totalScore += geoLocationFlag.score;
    }

    // Check for high-value transactions
    const highValueFlag = await this.checkHighValueTransaction(context);
    if (highValueFlag) {
      flags.push(highValueFlag);
      totalScore += highValueFlag.score;
    }

    // Check for repeated refunds pattern
    const refundPatternFlag = await this.checkRepeatedRefunds(context);
    if (refundPatternFlag) {
      flags.push(refundPatternFlag);
      totalScore += refundPatternFlag.score;
    }

    // Check device fingerprint consistency
    const deviceFlag = await this.checkDeviceConsistency(context);
    if (deviceFlag) {
      flags.push(deviceFlag);
      totalScore += deviceFlag.score;
    }

    // Check for suspicious user agent
    const userAgentFlag = await this.checkSuspiciousUserAgent(context);
    if (userAgentFlag) {
      flags.push(userAgentFlag);
      totalScore += userAgentFlag.score;
    }

    // Check velocity (usage frequency)
    const velocityFlag = await this.checkVelocityLimits(context);
    if (velocityFlag) {
      flags.push(velocityFlag);
      totalScore += velocityFlag.score;
    }

    // Determine risk level and recommendations
    const risk = this.calculateRiskLevel(totalScore);
    const patterns = await this.findSimilarUsagePatterns(context);

    return {
      score: Math.min(totalScore, 100),
      risk,
      flags,
      patterns,
      shouldBlock: totalScore >= 80 || flags.some((f) => f.severity === 'critical'),
      requiresReview: totalScore >= 60 || flags.some((f) => f.severity === 'high'),
      recommendations: this.generateRecommendations(flags, totalScore),
    };
  }

  /**
   * Analyze usage patterns across users for sophisticated fraud detection
   */
  async analyzeUsagePatterns(
    timeframe: Date = new Date(Date.now() - 24 * 60 * 60 * 1000)
  ): Promise<SuspiciousPattern[]> {
    const patterns: SuspiciousPattern[] = [];

    try {
      // Pattern 1: Multiple users from same IP
      const ipPatterns = await this.usageHistoryModel.aggregate([
        { $match: { createdAt: { $gte: timeframe }, status: UsageStatus.APPLIED } },
        { $group: { _id: '$ipAddress', users: { $addToSet: '$userId' }, count: { $sum: 1 } } },
        { $match: { $expr: { $gt: [{ $size: '$users' }, 5] } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]);

      for (const pattern of ipPatterns) {
        patterns.push({
          pattern: 'multiple_users_same_ip',
          confidence: Math.min((pattern.users.length / 10) * 100, 100),
          occurrences: pattern.count,
          timeframe: '24h',
          description: `${pattern.users.length} different users from IP ${pattern._id}`,
        });
      }

      // Pattern 2: Rapid sequential usage of same coupon
      const rapidUsagePatterns = await this.usageHistoryModel.aggregate([
        { $match: { createdAt: { $gte: timeframe }, status: UsageStatus.APPLIED } },
        {
          $group: {
            _id: '$couponCode',
            usages: {
              $push: { userId: '$userId', createdAt: '$createdAt', ipAddress: '$ipAddress' },
            },
            count: { $sum: 1 },
          },
        },
        { $match: { count: { $gt: 20 } } },
      ]);

      for (const pattern of rapidUsagePatterns) {
        const timeDiffs = [];
        for (let i = 1; i < pattern.usages.length; i++) {
          const diff =
            new Date(pattern.usages[i].createdAt).getTime() -
            new Date(pattern.usages[i - 1].createdAt).getTime();
          timeDiffs.push(diff);
        }
        const avgTimeDiff = timeDiffs.reduce((a, b) => a + b, 0) / timeDiffs.length;

        if (avgTimeDiff < 30000) {
          // Less than 30 seconds average
          patterns.push({
            pattern: 'rapid_sequential_usage',
            confidence: Math.min(((30000 - avgTimeDiff) / 30000) * 100, 100),
            occurrences: pattern.count,
            timeframe: '24h',
            description: `Coupon ${pattern._id} used ${pattern.count} times with avg ${(
              avgTimeDiff / 1000
            ).toFixed(1)}s interval`,
          });
        }
      }

      // Pattern 3: Coordinated usage from different accounts
      const coordinatedPatterns = await this.usageHistoryModel.aggregate([
        { $match: { createdAt: { $gte: timeframe }, status: UsageStatus.APPLIED } },
        {
          $group: {
            _id: {
              couponCode: '$couponCode',
              ipAddress: '$ipAddress',
              userAgent: '$userAgent',
            },
            users: { $addToSet: '$userId' },
            count: { $sum: 1 },
          },
        },
        { $match: { $expr: { $gt: [{ $size: '$users' }, 3] } } },
      ]);

      for (const pattern of coordinatedPatterns) {
        patterns.push({
          pattern: 'coordinated_usage',
          confidence: Math.min((pattern.users.length / 5) * 100, 100),
          occurrences: pattern.count,
          timeframe: '24h',
          description: `${pattern.users.length} users used ${pattern._id.couponCode} from same device/IP`,
        });
      }
    } catch (error) {
      console.error('Error analyzing usage patterns:', error);
    }

    return patterns.sort((a, b) => b.confidence - a.confidence);
  }

  /**
   * Find similar usage patterns for a specific context
   */
  async findSimilarUsagePatterns(context: UsageValidationContext): Promise<SuspiciousPattern[]> {
    const patterns: SuspiciousPattern[] = [];
    const lookbackDays = 7;
    const lookbackDate = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000);

    try {
      // Find similar IP usage patterns
      const similarIPUsage = await this.usageHistoryModel.countDocuments({
        ipAddress: context.ipAddress,
        userId: { $ne: context.userId },
        createdAt: { $gte: lookbackDate },
      });

      if (similarIPUsage > 10) {
        patterns.push({
          pattern: 'shared_ip_usage',
          confidence: Math.min((similarIPUsage / 20) * 100, 100),
          occurrences: similarIPUsage,
          timeframe: `${lookbackDays}d`,
          description: `IP address used by ${similarIPUsage} other users recently`,
        });
      }

      // Find similar device fingerprint
      if (context.deviceFingerprint) {
        const similarDeviceUsage = await this.usageHistoryModel.countDocuments({
          'deviceFingerprint.userAgent': context.deviceFingerprint.userAgent,
          userId: { $ne: context.userId },
          createdAt: { $gte: lookbackDate },
        });

        if (similarDeviceUsage > 5) {
          patterns.push({
            pattern: 'shared_device_usage',
            confidence: Math.min((similarDeviceUsage / 10) * 100, 100),
            occurrences: similarDeviceUsage,
            timeframe: `${lookbackDays}d`,
            description: `Device fingerprint used by ${similarDeviceUsage} other users recently`,
          });
        }
      }
    } catch (error) {
      console.error('Error finding similar patterns:', error);
    }

    return patterns;
  }

  /**
   * Validate usage history data before saving
   */
  validateUsageHistoryData(data: any): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];

    // Required fields validation
    if (!data.couponCode || typeof data.couponCode !== 'string') {
      errors.push('Coupon code is required and must be a string');
    }

    if (!data.userId || typeof data.userId !== 'string') {
      errors.push('User ID is required and must be a string');
    }

    // Optional fields validation - only validate if provided
    if (data.ipAddress !== undefined && (!data.ipAddress || typeof data.ipAddress !== 'string')) {
      errors.push('IP address must be a string when provided');
    }

    if (data.userAgent !== undefined && (!data.userAgent || typeof data.userAgent !== 'string')) {
      errors.push('User agent must be a string when provided');
    }

    if (typeof data.discountAmount !== 'number' || data.discountAmount < 0) {
      errors.push('Discount amount must be a non-negative number');
    }

    if (typeof data.originalAmount !== 'number' || data.originalAmount < 0) {
      errors.push('Original amount must be a non-negative number');
    }

    if (typeof data.finalAmount !== 'number' || data.finalAmount < 0) {
      errors.push('Final amount must be a non-negative number');
    }

    // Business logic validation
    if (data.discountAmount > data.originalAmount) {
      errors.push('Discount amount cannot exceed original amount');
    }

    if (data.finalAmount > data.originalAmount) {
      errors.push('Final amount cannot exceed original amount');
    }

    // Fraud score validation
    if (
      data.fraudScore !== undefined &&
      (typeof data.fraudScore !== 'number' || data.fraudScore < 0 || data.fraudScore > 100)
    ) {
      errors.push('Fraud score must be a number between 0 and 100');
    }

    // IP address format validation (basic)
    const ipRegex =
      /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$|^(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/;
    if (data.ipAddress && !ipRegex.test(data.ipAddress)) {
      errors.push('Invalid IP address format');
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  // === PRIVATE HELPER METHODS ===

  private async checkBasicCouponValidity(
    coupon: CouponDocument,
    context: UsageValidationContext
  ): Promise<UsageValidationResult> {
    const now = new Date();

    // Check date validity
    if (now < coupon.validFrom) {
      return {
        isValid: false,
        reason: 'Coupon is not yet valid',
        riskLevel: FraudRisk.LOW,
        fraudScore: 0,
      };
    }

    if (now > coupon.validTo) {
      return {
        isValid: false,
        reason: 'Coupon has expired',
        riskLevel: FraudRisk.LOW,
        fraudScore: 0,
      };
    }

    // Check global usage limits
    if (coupon.maxUsage && coupon.usageCount >= coupon.maxUsage) {
      throw new CouponUsageLimitExceededException('Coupon usage limit exceeded', {
        couponCode: coupon.code,
        maxUsage: coupon.maxUsage,
        currentUsage: coupon.usageCount,
        limitType: 'global',
      });
    }

    // Check minimum order value
    if (coupon.minOrderValue && context.cartValue < coupon.minOrderValue) {
      return {
        isValid: false,
        reason: `Minimum order value of ${coupon.minOrderValue} not met`,
        riskLevel: FraudRisk.LOW,
        fraudScore: 0,
      };
    }

    return {
      isValid: true,
      riskLevel: FraudRisk.LOW,
      fraudScore: 0,
    };
  }

  private async checkUserSpecificLimits(
    coupon: CouponDocument,
    context: UsageValidationContext
  ): Promise<UsageValidationResult> {
    // Check per-user limits
    if (coupon.perUserLimit || coupon.maxUsagePerUser) {
      const userUsageCount = await this.usageHistoryModel.countDocuments({
        couponCode: context.couponCode,
        userId: context.userId,
        status: { $in: [UsageStatus.APPLIED, UsageStatus.PENDING] },
      });

      const limit = coupon.maxUsagePerUser || coupon.perUserLimit || 1;
      if (userUsageCount >= limit) {
        throw new CouponUsageLimitExceededException(
          `User has exceeded the usage limit of ${limit} for this coupon`,
          {
            couponCode: context.couponCode,
            perUserLimit: limit,
            currentUserUsage: userUsageCount,
            userId: context.userId,
            limitType: 'per-user',
          }
        );
      }
    }

    // Check cooldown period
    if (coupon.cooldownPeriodHours && coupon.cooldownPeriodHours > 0) {
      const cooldownStart = new Date(Date.now() - coupon.cooldownPeriodHours * 60 * 60 * 1000);
      const recentUsage = await this.usageHistoryModel
        .findOne({
          couponCode: context.couponCode,
          userId: context.userId,
          status: { $in: [UsageStatus.APPLIED, UsageStatus.PENDING] },
          createdAt: { $gte: cooldownStart },
        })
        .lean();

      if (recentUsage) {
        const nextAllowed = new Date(
          (recentUsage as any).createdAt.getTime() + coupon.cooldownPeriodHours * 60 * 60 * 1000
        );
        return {
          isValid: false,
          reason: `Cooldown period active. Next usage allowed after ${nextAllowed.toISOString()}`,
          nextAllowedUsage: nextAllowed,
          riskLevel: FraudRisk.LOW,
          fraudScore: 0,
        };
      }
    }

    // Check daily usage limits
    if (coupon.maxUsagePerDay) {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const todayUsage = await this.usageHistoryModel.countDocuments({
        couponCode: context.couponCode,
        userId: context.userId,
        status: { $in: [UsageStatus.APPLIED, UsageStatus.PENDING] },
        createdAt: { $gte: todayStart },
      });

      if (todayUsage >= coupon.maxUsagePerDay) {
        throw new CouponUsageLimitExceededException(
          `Daily usage limit of ${coupon.maxUsagePerDay} exceeded`,
          {
            couponCode: context.couponCode,
            dailyLimit: coupon.maxUsagePerDay,
            currentDailyUsage: todayUsage,
            userId: context.userId,
            limitType: 'daily',
          }
        );
      }
    }

    return {
      isValid: true,
      riskLevel: FraudRisk.LOW,
      fraudScore: 0,
    };
  }

  private async getRemainingUsage(
    coupon: CouponDocument,
    context: UsageValidationContext
  ): Promise<number | undefined> {
    if (!coupon.maxUsagePerUser && !coupon.perUserLimit) {
      return undefined;
    }

    const userUsageCount = await this.usageHistoryModel.countDocuments({
      couponCode: context.couponCode,
      userId: context.userId,
      status: { $in: [UsageStatus.APPLIED, UsageStatus.PENDING] },
    });

    const limit = coupon.maxUsagePerUser || coupon.perUserLimit || 1;
    return Math.max(0, limit - userUsageCount);
  }

  private async getNextAllowedUsage(
    coupon: CouponDocument,
    context: UsageValidationContext
  ): Promise<Date | undefined> {
    if (!coupon.cooldownPeriodHours || coupon.cooldownPeriodHours <= 0) {
      return undefined;
    }

    const recentUsage = await this.usageHistoryModel
      .findOne(
        {
          couponCode: context.couponCode,
          userId: context.userId,
          status: { $in: [UsageStatus.APPLIED, UsageStatus.PENDING] },
        },
        {},
        { sort: { createdAt: -1 } }
      )
      .lean();

    if (!recentUsage) {
      return undefined;
    }

    return new Date(
      (recentUsage as any).createdAt.getTime() + coupon.cooldownPeriodHours * 60 * 60 * 1000
    );
  }

  // === FRAUD DETECTION HELPER METHODS ===

  private async checkRapidUsage(context: UsageValidationContext): Promise<FraudFlag | null> {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    const recentUsageCount = await this.usageHistoryModel.countDocuments({
      userId: context.userId,
      createdAt: { $gte: fiveMinutesAgo },
    });

    if (recentUsageCount >= 5) {
      return {
        type: FraudFlagType.RAPID_USAGE,
        severity: 'high',
        description: `User attempted ${recentUsageCount} coupon usages in 5 minutes`,
        score: 25,
        metadata: { usageCount: recentUsageCount, timeframe: '5min' },
      };
    }

    return null;
  }

  private async checkMultipleIPs(context: UsageValidationContext): Promise<FraudFlag | null> {
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const uniqueIPs = await this.usageHistoryModel.distinct('ipAddress', {
      userId: context.userId,
      createdAt: { $gte: oneDayAgo },
    });

    if (uniqueIPs.length >= 5) {
      return {
        type: FraudFlagType.MULTIPLE_IPS,
        severity: 'medium',
        description: `User used ${uniqueIPs.length} different IP addresses in 24 hours`,
        score: 15,
        metadata: { ipCount: uniqueIPs.length, timeframe: '24h' },
      };
    }

    return null;
  }

  private async checkUnusualLocation(context: UsageValidationContext): Promise<FraudFlag | null> {
    if (!context.geoLocation?.country) {
      return null;
    }

    const userHistory = await this.usageHistoryModel
      .find({
        userId: context.userId,
        'geoLocation.country': { $exists: true },
      })
      .limit(10)
      .sort({ createdAt: -1 });

    if (userHistory.length >= 3) {
      const historicalCountries = userHistory.map((h) => h.geoLocation?.country).filter(Boolean);
      const uniqueCountries = [...new Set(historicalCountries)];

      if (
        !historicalCountries.includes(context.geoLocation.country) &&
        uniqueCountries.length >= 2
      ) {
        return {
          type: FraudFlagType.UNUSUAL_LOCATION,
          severity: 'medium',
          description: `Usage from new country: ${context.geoLocation.country}`,
          score: 20,
          metadata: {
            newCountry: context.geoLocation.country,
            historicalCountries: uniqueCountries,
          },
        };
      }
    }

    return null;
  }

  private async checkHighValueTransaction(
    context: UsageValidationContext
  ): Promise<FraudFlag | null> {
    // Calculate user's average transaction value
    const userHistory = await this.usageHistoryModel
      .find({
        userId: context.userId,
        status: UsageStatus.APPLIED,
      })
      .limit(20)
      .sort({ createdAt: -1 });

    if (userHistory.length >= 3) {
      const avgValue =
        userHistory.reduce((sum, usage) => sum + usage.originalAmount, 0) / userHistory.length;

      if (context.cartValue > avgValue * 3 && context.cartValue > 500) {
        return {
          type: FraudFlagType.HIGH_VALUE_TRANSACTION,
          severity: 'medium',
          description: `Transaction value ${context.cartValue} is ${(
            context.cartValue / avgValue
          ).toFixed(1)}x user's average`,
          score: 15,
          metadata: {
            currentValue: context.cartValue,
            averageValue: avgValue,
            multiplier: context.cartValue / avgValue,
          },
        };
      }
    }

    return null;
  }

  private async checkRepeatedRefunds(context: UsageValidationContext): Promise<FraudFlag | null> {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const refundCount = await this.usageHistoryModel.countDocuments({
      userId: context.userId,
      status: UsageStatus.REFUNDED,
      createdAt: { $gte: thirtyDaysAgo },
    });

    if (refundCount >= 3) {
      return {
        type: FraudFlagType.REPEATED_REFUNDS,
        severity: 'high',
        description: `User has ${refundCount} refunds in the last 30 days`,
        score: 30,
        metadata: { refundCount, timeframe: '30d' },
      };
    }

    return null;
  }

  private async checkDeviceConsistency(context: UsageValidationContext): Promise<FraudFlag | null> {
    if (!context.deviceFingerprint) {
      return null;
    }

    const recentUsage = await this.usageHistoryModel.findOne(
      {
        userId: context.userId,
        'deviceFingerprint.userAgent': { $exists: true },
      },
      {},
      { sort: { createdAt: -1 } }
    );

    if (recentUsage?.deviceFingerprint) {
      const currentDevice = context.deviceFingerprint;
      const lastDevice = recentUsage.deviceFingerprint;

      // Check for significant device changes
      if (
        lastDevice.osName !== currentDevice.osName ||
        lastDevice.browserName !== currentDevice.browserName ||
        lastDevice.deviceType !== currentDevice.deviceType
      ) {
        return {
          type: FraudFlagType.DEVICE_MISMATCH,
          severity: 'low',
          description: 'Device fingerprint changed significantly',
          score: 10,
          metadata: {
            previousDevice: lastDevice,
            currentDevice: currentDevice,
          },
        };
      }
    }

    return null;
  }

  private async checkSuspiciousUserAgent(
    context: UsageValidationContext
  ): Promise<FraudFlag | null> {
    const suspiciousPatterns = [
      /bot/i,
      /crawler/i,
      /spider/i,
      /wget/i,
      /curl/i,
      /python/i,
      /java/i,
      /php/i,
      /nodejs/i,
    ];

    const isSuspicious = suspiciousPatterns.some((pattern) =>
      pattern.test(context.userAgent as string)
    );

    if (isSuspicious) {
      return {
        type: FraudFlagType.SUSPICIOUS_USER_AGENT,
        severity: 'high',
        description: 'User agent indicates automated/bot activity',
        score: 35,
        metadata: { userAgent: context.userAgent },
      };
    }

    return null;
  }

  private async checkVelocityLimits(context: UsageValidationContext): Promise<FraudFlag | null> {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const hourlyUsage = await this.usageHistoryModel.countDocuments({
      $or: [{ userId: context.userId }, { ipAddress: context.ipAddress }],
      createdAt: { $gte: oneHourAgo },
    });

    if (hourlyUsage >= 10) {
      return {
        type: FraudFlagType.VELOCITY_CHECK,
        severity: 'high',
        description: `${hourlyUsage} coupon attempts from user/IP in last hour`,
        score: 25,
        metadata: { usageCount: hourlyUsage, timeframe: '1h' },
      };
    }

    return null;
  }

  private calculateRiskLevel(score: number): FraudRisk {
    if (score >= 80) return FraudRisk.CRITICAL;
    if (score >= 60) return FraudRisk.HIGH;
    if (score >= 40) return FraudRisk.MEDIUM;
    return FraudRisk.LOW;
  }

  private generateRecommendations(flags: FraudFlag[], totalScore: number): string[] {
    const recommendations: string[] = [];

    if (totalScore >= 80) {
      recommendations.push('Block transaction immediately');
      recommendations.push('Flag user account for manual review');
    } else if (totalScore >= 60) {
      recommendations.push('Require additional verification');
      recommendations.push('Monitor user activity closely');
    } else if (totalScore >= 40) {
      recommendations.push('Apply enhanced monitoring');
      recommendations.push('Consider transaction limits');
    }

    // Specific recommendations based on flags
    const flagTypes = flags.map((f) => f.type);

    if (flagTypes.includes(FraudFlagType.RAPID_USAGE)) {
      recommendations.push('Implement rate limiting');
    }

    if (flagTypes.includes(FraudFlagType.MULTIPLE_IPS)) {
      recommendations.push('Verify user identity');
    }

    if (flagTypes.includes(FraudFlagType.SUSPICIOUS_USER_AGENT)) {
      recommendations.push('Block automated access');
    }

    return recommendations;
  }
}
