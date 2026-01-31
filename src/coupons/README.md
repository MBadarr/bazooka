# Enhanced Coupons Module with Fraud Detection & Usage Analytics

## Overview

This enhanced coupons module provides a comprehensive coupon management system with advanced fraud detection, detailed usage analytics, and category-based targeting. The system is designed for enterprise-scale applications requiring sophisticated coupon management and fraud prevention.

## Features

### 🔒 Fraud Detection & Security
- **Real-time fraud scoring** with machine learning-like pattern detection
- **IP address tracking** and geolocation analysis
- **Device fingerprinting** for consistent user identification
- **Velocity checks** for rapid usage detection
- **User behavior analysis** across multiple sessions
- **Automated fraud flagging** with manual review capabilities

### 📊 Advanced Analytics
- **Comprehensive usage tracking** with detailed metrics
- **Geographic distribution** analysis
- **Device and browser analytics**
- **Time-based usage patterns**
- **Campaign performance tracking**
- **Conversion and refund rate monitoring**

### 🎯 Category Targeting
- **Category-specific eligibility** with hierarchical support
- **Category-based discount tiers** with custom rules
- **Product variant targeting**
- **Vendor-specific restrictions**
- **User tier-based eligibility**

### ⚡ Enhanced Features
- **Tiered discounts** based on order value
- **Cooldown periods** between usage
- **Daily usage limits** per user and globally
- **Recurring validity patterns** (daily, weekly, monthly, yearly)
- **Campaign tagging** for marketing attribution
- **Affiliate tracking** integration

## Architecture

### Core Components

1. **Schemas**
   - `coupon.schema.ts` - Enhanced coupon definitions
   - `coupon-usage-history.schema.ts` - Comprehensive usage tracking
   - `coupon-usage.schema.ts` - Legacy compatibility layer

2. **Validation Utilities**
   - `coupon-usage-validation.utils.ts` - Fraud detection and validation
   - `category-validation.utils.ts` - Category eligibility logic

3. **Interfaces**
   - `coupon-usage.interfaces.ts` - TypeScript interfaces for type safety

4. **DTOs**
   - Enhanced with fraud detection fields and category targeting
   - Comprehensive validation with class-validator decorators

## Data Models

### Enhanced Coupon Schema

```typescript
interface Coupon {
  // Basic fields
  code: string;
  type: CouponType;
  discount?: number;
  
  // Category targeting
  categoryEligibility: boolean;
  applicableCategories: ObjectId[];
  excludedCategories: ObjectId[];
  applicableSubcategories: ObjectId[];
  categoryDiscounts: CategoryDiscount[];
  
  // Enhanced usage limits
  maxUsagePerUser?: number;
  maxUsagePerDay?: number;
  cooldownPeriodHours: number;
  
  // Advanced features
  tieredDiscounts: TieredDiscount[];
  recurringValidity?: RecurringType;
  variantEligibility: ObjectId[];
  
  // Analytics & tracking
  trackDetailedUsage: boolean;
  campaignTags: string[];
  affiliateCode?: string;
  userTiers: UserTier[];
}
```

### Usage History Schema

```typescript
interface CouponUsageHistory {
  // Core tracking
  couponCode: string;
  couponId: ObjectId;
  userId: ObjectId;
  orderId?: ObjectId;
  discountAmount: number;
  originalAmount: number;
  finalAmount: number;
  currency: string;
  status: UsageStatus;
  
  // Fraud detection
  ipAddress: string;
  userAgent: string;
  sessionId?: string;
  fraudScore: number;
  fraudRisk: FraudRisk;
  flaggedAsFraud: boolean;
  fraudReason?: string;
  
  // Analytics
  appliedCategories: ObjectId[];
  appliedVendors: ObjectId[];
  categoryDiscountAmount: number;
  campaignTags: string[];
  affiliateCode?: string;
  
  // Timing analytics
  timeToApplySeconds?: number;
  timeToCheckoutSeconds?: number;
  cartCreatedAt?: Date;
  couponAppliedAt?: Date;
  checkoutCompletedAt?: Date;
  
  // Detailed tracking
  orderSnapshot?: OrderSnapshot;
  appliedItems: AppliedItem[];
  geoLocation?: GeoLocation;
  deviceFingerprint?: DeviceFingerprint;
}
```

## Usage Examples

### Basic Coupon Application

```typescript
const applyCouponDto: ApplyCouponDto = {
  userId: 'user123',
  couponCode: 'SAVE20',
  cartItems: [
    {
      productId: 'prod1',
      vendorId: 'vendor1',
      quantity: 2,
      unitPrice: 50,
      totalPrice: 100,
    }
  ],
  cartSubtotal: 100,
  // Fraud detection fields
  ipAddress: '192.168.1.1',
  userAgent: 'Mozilla/5.0...',
  sessionId: 'session123',
  geoLocation: {
    country: 'Kuwait',
    city: 'Kuwait City'
  },
  deviceFingerprint: {
    userAgent: 'Mozilla/5.0...',
    browserName: 'Chrome',
    osName: 'Windows'
  }
};

const result = await couponsService.applyCoupon(applyCouponDto);
```

### Creating Advanced Coupons

```typescript
const createCouponDto: CreateCouponDto = {
  code: 'CATEGORY20',
  type: CouponType.PERCENTAGE_DISCOUNT,
  discount: 20,
  validFrom: '2024-01-01T00:00:00.000Z',
  validTo: '2024-12-31T23:59:59.000Z',
  
  // Category targeting
  categoryEligibility: true,
  applicableCategories: ['electronics', 'books'],
  excludedCategories: ['gift-cards'],
  
  // Enhanced limits
  maxUsagePerUser: 3,
  maxUsagePerDay: 100,
  cooldownPeriodHours: 24,
  
  // Tiered discounts
  tieredDiscounts: [
    { minAmount: 100, discount: 10, discountType: 'percentage' },
    { minAmount: 200, discount: 20, discountType: 'percentage' },
    { minAmount: 500, discount: 25, discountType: 'percentage' }
  ],
  
  // Analytics
  trackDetailedUsage: true,
  campaignTags: ['summer-sale', 'mobile-app'],
  affiliateCode: 'PARTNER123',
  userTiers: [UserTier.GOLD, UserTier.PLATINUM]
};

const coupon = await couponsService.create(createCouponDto);
```

### Fraud Detection Analysis

```typescript
// Get usage patterns analysis
const patterns = await couponsService.analyzeUsagePatterns();

// Get comprehensive metrics
const metrics = await couponsService.getUsageMetrics({
  dateFrom: new Date('2024-01-01'),
  dateTo: new Date('2024-01-31'),
  fraudRisk: [FraudRisk.HIGH, FraudRisk.CRITICAL]
});

// Flag suspicious usage
await couponsService.flagAsFraud(
  usageHistoryId,
  'Multiple rapid attempts from same IP',
  adminUserId
);
```

### Usage History Queries

```typescript
const usageHistory = await couponsService.getUsageHistory({
  couponCode: 'SAVE20',
  status: [UsageStatus.APPLIED, UsageStatus.REFUNDED],
  fraudRisk: FraudRisk.HIGH,
  dateFrom: new Date('2024-01-01'),
  dateTo: new Date('2024-01-31'),
  page: 1,
  limit: 50,
  sortBy: 'createdAt',
  sortOrder: 'desc'
});
```

## Fraud Detection Algorithms

### Scoring System (0-100)

- **Rapid Usage (25 points)**: 5+ attempts in 5 minutes
- **Multiple IPs (15 points)**: 5+ different IPs in 24 hours
- **Suspicious User Agent (35 points)**: Bot-like user agents
- **High Value Transaction (15 points)**: 3x user's average order
- **Repeated Refunds (30 points)**: 3+ refunds in 30 days
- **Device Mismatch (10 points)**: Significant device changes
- **Velocity Check (25 points)**: 10+ attempts from IP/user in 1 hour

### Risk Levels

- **Low (0-39)**: Normal usage patterns
- **Medium (40-59)**: Monitor closely, apply additional checks
- **High (60-79)**: Require manual review, enhanced monitoring
- **Critical (80-100)**: Block transaction, flag for investigation

### Pattern Detection

1. **Multiple Users Same IP**: 5+ users from single IP in 24h
2. **Rapid Sequential Usage**: Average time between uses < 30 seconds
3. **Coordinated Usage**: Multiple users with identical device fingerprints
4. **Geographic Anomalies**: Usage from new countries
5. **Time-based Patterns**: Unusual usage hours or days

## Analytics & Reporting

### Available Metrics

- **Usage Statistics**: Total/successful/fraudulent/refunded usage
- **Performance Metrics**: Conversion rates, average discounts
- **Geographic Distribution**: Usage by country/region/city
- **Device Analytics**: Browser, OS, device type breakdown
- **Time Analysis**: Hourly and daily usage patterns
- **Campaign Performance**: Tag-based attribution
- **Fraud Metrics**: Risk distribution, flag rates

### Dashboard Integration

The service provides comprehensive metrics suitable for integration with business intelligence tools:

```typescript
const dashboardData = await couponsService.getUsageMetrics({
  dateFrom: startDate,
  dateTo: endDate
});

// Returns structured data for charts and KPIs
console.log({
  totalRevenueSaved: dashboardData.totalDiscountGiven,
  fraudRate: dashboardData.fraudRate,
  topCoupons: dashboardData.topPerformingCoupons,
  geoDistribution: dashboardData.geographicDistribution
});
```

## Performance Considerations

### Database Indexing

The system includes comprehensive MongoDB indexes for optimal query performance:

- **Compound indexes** for complex fraud detection queries
- **Sparse indexes** for optional fields
- **Text indexes** for search functionality
- **Time-based indexes** for analytics queries

### Scalability Features

- **Lean queries** for high-performance operations
- **Aggregation pipelines** for complex analytics
- **Batch operations** for bulk updates
- **Pagination** for large result sets

## Security Best Practices

1. **Input Validation**: All inputs validated with class-validator
2. **Type Safety**: Comprehensive TypeScript interfaces
3. **Rate Limiting**: Built-in velocity checks
4. **IP Tracking**: Comprehensive IP-based fraud detection
5. **Audit Trail**: Complete modification history
6. **Data Encryption**: Sensitive data protection (implement as needed)

## Testing

The module includes comprehensive test coverage:

- **Unit Tests**: Individual component testing
- **Integration Tests**: Service method testing
- **Fraud Detection Tests**: Algorithm validation
- **Edge Case Testing**: Boundary condition validation

Run tests with:
```bash
npm test src/coupons/__tests__/
```

## Migration Guide

### From Basic Coupons

1. **Schema Migration**: Add new fields with default values
2. **Data Migration**: Populate existing records with defaults
3. **API Updates**: Update client applications to use new fields
4. **Monitoring**: Implement fraud detection dashboards

### Backward Compatibility

- All existing coupon functionality preserved
- Legacy `coupon-usage.schema.ts` maintained for compatibility
- Gradual migration path for enhanced features

## Environment Configuration

Add to your environment variables:

```env
# Fraud Detection Thresholds
COUPON_FRAUD_SCORE_THRESHOLD=70
COUPON_AUTO_BLOCK_THRESHOLD=80
COUPON_VELOCITY_LIMIT=10

# Analytics Settings
COUPON_TRACKING_ENABLED=true
COUPON_DETAILED_LOGGING=true

# Geographic Services (optional)
GEOIP_SERVICE_URL=https://api.geoip.com
GEOIP_API_KEY=your_api_key
```

## Support & Maintenance

### Monitoring

Implement monitoring for:
- High fraud score alerts
- Unusual usage pattern notifications
- Performance metric thresholds
- Error rate monitoring

### Regular Maintenance

- Review fraud detection thresholds monthly
- Analyze usage patterns for optimization
- Update category mappings as needed
- Archive old usage history data

## API Documentation

The enhanced module provides comprehensive Swagger documentation. Access at `/api/docs` when running the application.

### Key Endpoints

- `POST /coupons/apply` - Apply coupon with fraud detection
- `GET /coupons/usage-history` - Query usage history
- `GET /coupons/usage-metrics` - Get analytics metrics
- `POST /coupons/flag-fraud` - Flag fraudulent usage
- `GET /coupons/analyze-patterns` - Get suspicious patterns

## License

This enhanced coupons module is proprietary software designed for enterprise e-commerce applications.
