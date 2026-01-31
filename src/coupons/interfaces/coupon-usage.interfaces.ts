import {
  UsageStatus,
  FraudRisk,
  GeoLocation,
  DeviceFingerprint,
  AppliedItem,
  OrderSnapshot,
} from '../schemas/coupon-usage-history.schema';
import { UserTier } from '../schemas/coupon.schema';

// === USAGE VALIDATION INTERFACES ===

export interface UsageValidationResult {
  isValid: boolean;
  reason?: string;
  remainingUsage?: number;
  nextAllowedUsage?: Date;
  fraudWarnings?: string[];
  riskLevel: FraudRisk;
  fraudScore: number;
}

export interface UsageValidationContext {
  userId: string;
  couponCode: string;
  ipAddress?: string;
  userAgent?: string;
  sessionId?: string;
  cartValue: number;
  cartItems: ValidationCartItem[];
  geoLocation?: GeoLocation;
  deviceFingerprint?: DeviceFingerprint;
  userTier?: UserTier;
  isFirstOrder?: boolean;
  accountAge?: number; // in days
  previousOrderCount?: number;
}

export interface ValidationCartItem {
  productId: string;
  vendorId: string;
  categoryId?: string;
  subcategoryId?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

// === FRAUD ANALYSIS INTERFACES ===

export interface FraudAnalysis {
  score: number;
  risk: FraudRisk;
  flags: FraudFlag[];
  recommendations: string[];
  shouldBlock: boolean;
  requiresReview: boolean;
  patterns: SuspiciousPattern[];
}

export interface FraudFlag {
  type: FraudFlagType;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  score: number;
  metadata?: Record<string, any>;
}

export enum FraudFlagType {
  RAPID_USAGE = 'rapid_usage',
  MULTIPLE_IPS = 'multiple_ips',
  UNUSUAL_LOCATION = 'unusual_location',
  HIGH_VALUE_TRANSACTION = 'high_value_transaction',
  REPEATED_REFUNDS = 'repeated_refunds',
  DEVICE_MISMATCH = 'device_mismatch',
  SUSPICIOUS_USER_AGENT = 'suspicious_user_agent',
  VELOCITY_CHECK = 'velocity_check',
  BLACKLISTED_IP = 'blacklisted_ip',
  BEHAVIORAL_ANOMALY = 'behavioral_anomaly',
}

export interface SuspiciousPattern {
  pattern: string;
  confidence: number;
  occurrences: number;
  timeframe: string;
  description: string;
}

// === USAGE HISTORY DTOs ===

export interface CreateUsageHistoryDto {
  couponCode: string;
  couponId: string;
  userId: string;
  orderId?: string;
  discountAmount: number;
  originalAmount: number;
  finalAmount: number;
  currency: string;
  status: UsageStatus;
  ipAddress?: string;
  userAgent?: string;
  sessionId?: string;
  appliedCategories?: string[];
  appliedVendors?: string[];
  categoryDiscountAmount?: number;
  campaignTags?: string[];
  affiliateCode?: string;
  promoChannel?: string;
  timeToApplySeconds?: number;
  cartCreatedAt?: Date;
  couponAppliedAt?: Date;
  orderSnapshot?: OrderSnapshot;
  appliedItems?: AppliedItem[];
  geoLocation?: GeoLocation;
  deviceFingerprint?: DeviceFingerprint;
  metadata?: Record<string, any>;
  notes?: string;
}

export interface UpdateUsageStatusDto {
  id: string;
  status: UsageStatus;
  orderId?: string;
  checkoutCompletedAt?: Date;
  timeToCheckoutSeconds?: number;
  refundAmount?: number;
  refundReason?: string;
  refundedAt?: Date;
  notes?: string;
  processedBy?: string;
}

// === FILTERING & ANALYTICS INTERFACES ===

export interface UsageHistoryFilters {
  couponCode?: string;
  couponId?: string;
  userId?: string;
  orderId?: string;
  status?: UsageStatus | UsageStatus[];
  fraudRisk?: FraudRisk | FraudRisk[];
  flaggedAsFraud?: boolean;
  ipAddress?: string;
  affiliateCode?: string;
  campaignTags?: string[];
  appliedCategories?: string[];
  appliedVendors?: string[];
  minDiscountAmount?: number;
  maxDiscountAmount?: number;
  minFraudScore?: number;
  maxFraudScore?: number;
  dateFrom?: Date;
  dateTo?: Date;
  geoLocation?: {
    country?: string;
    region?: string;
    city?: string;
  };
  deviceType?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface UsageAnalyticsOptions {
  timeframe: 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year';
  groupBy?: 'coupon' | 'user' | 'category' | 'vendor' | 'affiliate' | 'campaign';
  includeFraudMetrics?: boolean;
  includeGeographics?: boolean;
  includeDeviceMetrics?: boolean;
  minUsageCount?: number;
}

// === BULK OPERATIONS ===

export interface BulkUsageOperation {
  operation: 'update_status' | 'flag_fraud' | 'unflag_fraud' | 'add_notes';
  filters: UsageHistoryFilters;
  data: Record<string, any>;
  dryRun?: boolean;
  batchSize?: number;
}

export interface BulkOperationResult {
  totalAffected: number;
  successful: number;
  failed: number;
  errors: string[];
  processedIds: string[];
}

// === ANALYTICS RESULTS ===

export interface UsageTrend {
  period: string;
  totalUsage: number;
  uniqueUsers: number;
  totalDiscount: number;
  averageDiscount: number;
  fraudulent: number;
  fraudRate: number;
  topCoupons: {
    code: string;
    usage: number;
    discount: number;
  }[];
  topCategories: {
    categoryId: string;
    usage: number;
    discount: number;
  }[];
}

export interface UsageMetrics {
  totalUsage: number;
  successfulUsage: number;
  fraudulentUsage: number;
  refundedUsage: number;
  totalDiscountGiven: number;
  averageDiscountPerUsage: number;
  uniqueUsers: number;
  averageUsagePerUser: number;
  fraudRate: number;
  refundRate: number;
  conversionRate: number;
  topPerformingCoupons: CouponPerformance[];
  geographicDistribution: GeographicUsage[];
  deviceDistribution: DeviceUsage[];
  timeDistribution: TimeUsage[];
}

export interface CouponPerformance {
  couponCode: string;
  couponId: string;
  totalUsage: number;
  successfulUsage: number;
  totalDiscount: number;
  averageDiscount: number;
  uniqueUsers: number;
  fraudCount: number;
  refundCount: number;
  conversionRate: number;
  roi?: number;
}

export interface GeographicUsage {
  country: string;
  region?: string;
  city?: string;
  usageCount: number;
  uniqueUsers: number;
  totalDiscount: number;
  fraudCount: number;
}

export interface DeviceUsage {
  deviceType: string;
  browserName?: string;
  osName?: string;
  usageCount: number;
  uniqueUsers: number;
  fraudCount: number;
}

export interface TimeUsage {
  hour: number;
  dayOfWeek: number;
  usageCount: number;
  averageDiscount: number;
  fraudCount: number;
}

// === MONITORING & ALERTS ===

export interface UsageMonitoringAlert {
  type: AlertType;
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  couponCode?: string;
  userId?: string;
  ipAddress?: string;
  threshold: number;
  current: number;
  triggeredAt: Date;
  acknowledged?: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: Date;
}

export enum AlertType {
  HIGH_FRAUD_RATE = 'high_fraud_rate',
  UNUSUAL_USAGE_SPIKE = 'unusual_usage_spike',
  REPEATED_FAILED_ATTEMPTS = 'repeated_failed_attempts',
  GEOGRAPHIC_ANOMALY = 'geographic_anomaly',
  DEVICE_ANOMALY = 'device_anomaly',
  HIGH_REFUND_RATE = 'high_refund_rate',
  VELOCITY_LIMIT_EXCEEDED = 'velocity_limit_exceeded',
  SUSPICIOUS_IP_ACTIVITY = 'suspicious_ip_activity',
}

// === CONCURRENT USAGE TRACKING ===

export interface ConcurrentUsageTracker {
  couponCode: string;
  activeAttempts: number;
  maxConcurrentAttempts: number;
  queuedAttempts: string[]; // user IDs
  processingAttempts: Map<string, Date>; // userId -> start time
  lastReset: Date;
}

// === REPORTING INTERFACES ===

export interface UsageReport {
  reportId: string;
  reportType: 'summary' | 'detailed' | 'fraud' | 'performance';
  generatedAt: Date;
  generatedBy: string;
  filters: UsageHistoryFilters;
  data: UsageMetrics | UsageTrend[] | FraudAnalysis[];
  totalRecords: number;
  exportFormat?: 'json' | 'csv' | 'excel';
  downloadUrl?: string;
}

export interface ReportRequest {
  reportType: 'summary' | 'detailed' | 'fraud' | 'performance';
  filters: UsageHistoryFilters;
  analytics?: UsageAnalyticsOptions;
  exportFormat?: 'json' | 'csv' | 'excel';
  includeCharts?: boolean;
  scheduledDelivery?: {
    email: string[];
    frequency: 'daily' | 'weekly' | 'monthly';
    enabled: boolean;
  };
}
