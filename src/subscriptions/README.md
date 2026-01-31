# Subscription Management System

A comprehensive subscription management system for the Buzoku marketplace platform, supporting multi-tier subscription plans for vendors with MyFatoorah payment integration.

## 🚀 Features

### ✅ Complete Implementation
- **Multi-tier Plans**: Basic, Premium, and Enterprise subscription plans
- **Feature Access Control**: Automatic enforcement of plan-based feature restrictions
- **Product Limits**: Automatic enforcement of product count limits per plan
- **Billing Management**: Automated recurring billing with prorated plan changes
- **Payment Integration**: Full MyFatoorah payment gateway integration
- **Webhook Processing**: Secure webhook handling for payment status updates
- **Trial Management**: Free trial periods with automatic conversion
- **Analytics & Reporting**: Comprehensive subscription metrics and revenue tracking
- **Audit Logging**: Complete audit trail for compliance

## 📋 Subscription Plans

### Basic Plan (29.99 KWD/month)
**Features Included:**
- ✅ Up to 50 products
- ✅ Basic analytics
- ✅ Standard support
- ✅ Mobile app access
- ✅ Order management
- ✅ Customer notifications

**Features NOT Included:**
- ❌ Advanced analytics
- ❌ Priority support
- ❌ Custom branding
- ❌ API access
- ❌ White label solution
- ❌ Dedicated manager

### Premium Plan (79.99 KWD/month) - Most Popular
**Features Included:**
- ✅ Unlimited products
- ✅ Advanced analytics
- ✅ Priority support
- ✅ Mobile app access
- ✅ Order management
- ✅ Customer notifications
- ✅ Custom branding
- ✅ Marketing tools
- ✅ Inventory management

**Features NOT Included:**
- ❌ API access
- ❌ White label solution
- ❌ Dedicated manager

### Enterprise Plan (199.99 KWD/month)
**Features Included:**
- ✅ Unlimited products
- ✅ Advanced analytics
- ✅ Priority support
- ✅ Mobile app access
- ✅ Order management
- ✅ Customer notifications
- ✅ Custom branding
- ✅ Marketing tools
- ✅ Inventory management
- ✅ API access
- ✅ White label solution
- ✅ Dedicated manager

## 🛠️ Setup & Installation

### 1. Environment Configuration
Add these variables to your `.env` file:

```env
# MyFatoorah Payment Gateway
MYFATOORAH_API_KEY=your_api_key_here
MYFATOORAH_WEBHOOK_SECRET=your_webhook_secret_here
MYFATOORAH_API_BASE_URL=https://apitest.myfatoorah.com

# Redis (required for job queues)
REDIS_URL=redis://127.0.0.1:6379

# Subscription Settings
SUBSCRIPTION_TRIAL_PERIOD_DAYS=14
SUBSCRIPTION_GRACE_PERIOD_DAYS=3
SUBSCRIPTION_MAX_RETRY_ATTEMPTS=3
```

### 2. Database Setup
The subscription system uses MongoDB with the following collections:
- `subscription_plans` - Available subscription plans
- `vendor_subscriptions` - Active vendor subscriptions
- `invoices` - Billing invoices and payment records
- `payment_methods` - Stored payment methods
- `subscription_audit_logs` - Audit trail for compliance

### 3. Seed Default Plans
Run the seeder to create default subscription plans:

```bash
npm run seed:subscription-plans
```

## 🔧 Usage

### For Vendors

#### 1. View Available Plans
```http
GET /api/vendor/subscriptions/plans
Authorization: Bearer <jwt_token>
```

#### 2. Create Subscription
```http
POST /api/vendor/subscriptions/checkout
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "planId": "plan_id_here",
  "billingCycle": "monthly",
  "autoRenew": true,
  "paymentMethodId": 1
}
```

#### 3. Check Feature Access
```http
GET /api/vendor/subscription/features
Authorization: Bearer <jwt_token>
```

#### 4. Check Specific Feature
```http
GET /api/vendor/subscription/features/check/advanced_analytics
Authorization: Bearer <jwt_token>
```

#### 5. Upgrade/Downgrade Plan
```http
PUT /api/vendor/subscriptions/upgrade
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "newPlanId": "premium_plan_id",
  "newBillingCycle": "yearly",
  "prorationBehavior": "immediate"
}
```

### For Admins

#### 1. Manage Subscription Plans
```http
GET /api/admin/subscription-plans
POST /api/admin/subscription-plans
PUT /api/admin/subscription-plans/:id
DELETE /api/admin/subscription-plans/:id
```

#### 2. View Subscription Analytics
```http
GET /api/admin/subscription-analytics
GET /api/admin/subscription-revenue
```

#### 3. Manage Vendor Subscriptions
```http
GET /api/admin/subscriptions
GET /api/admin/subscriptions/:id
POST /api/admin/subscriptions/:id/cancel
```

## 🔒 Feature Access Control

### Using Guards and Decorators

#### 1. Require Specific Features
```typescript
import { RequireFeature, FeatureAccessGuard } from '../subscriptions/guards/feature-access.guard';

@Controller('analytics')
@UseGuards(JwtAuthGuard, VendorGuard)
export class AnalyticsController {
  
  @Get('advanced')
  @UseGuards(FeatureAccessGuard)
  @RequireFeature('advanced_analytics') // Only Premium/Enterprise
  async getAdvancedAnalytics(@Req() req: any) {
    // This endpoint only accessible to Premium/Enterprise subscribers
    return this.analyticsService.getAdvancedAnalytics(req.user.id);
  }
}
```

#### 2. Enforce Product Limits
```typescript
import { RequireProductLimit, FeatureAccessGuard } from '../subscriptions/guards/feature-access.guard';

@Controller('products')
@UseGuards(JwtAuthGuard, VendorGuard)
export class ProductsController {
  
  @Post()
  @UseGuards(FeatureAccessGuard)
  @RequireProductLimit() // Automatically checks product limits
  async createProduct(@Body() dto: CreateProductDto, @Req() req: any) {
    // This will only execute if vendor hasn't exceeded their product limit
    return this.productsService.create(dto, req.user.id);
  }
}
```

#### 3. Access Subscription Data
```typescript
import { SubscriptionDataInterceptor } from '../subscriptions/interceptors/subscription-data.interceptor';

@Controller('dashboard')
@UseGuards(JwtAuthGuard, VendorGuard)
@UseInterceptors(SubscriptionDataInterceptor)
export class DashboardController {
  
  @Get()
  async getDashboard(@Req() req: any) {
    const features = req.subscriptionFeatures;
    const limits = req.subscriptionLimits;
    const plan = req.subscriptionPlan;
    
    return {
      dashboard: 'data',
      availableFeatures: features,
      productLimit: limits.maxProducts,
      currentPlan: plan?.name_en
    };
  }
}
```

### Manual Feature Checking
```typescript
import { SubscriptionFeatureAccessService } from '../subscriptions/services/subscription-feature-access.service';

@Injectable()
export class SomeService {
  constructor(
    private featureAccessService: SubscriptionFeatureAccessService
  ) {}
  
  async someMethod(vendorId: string) {
    // Check if vendor has access to a feature
    const hasAdvancedAnalytics = await this.featureAccessService.checkFeatureAccess(
      vendorId, 
      'advanced_analytics'
    );
    
    if (hasAdvancedAnalytics.hasAccess) {
      // Provide advanced analytics
    } else {
      // Show upgrade prompt
    }
    
    // Check product limits
    const productCheck = await this.featureAccessService.checkProductLimit(vendorId);
    if (!productCheck.canAddProduct) {
      throw new ForbiddenException(productCheck.reason);
    }
  }
}
```

## 🔄 Background Jobs

The system includes several background jobs for automated processing:

### 1. Billing Processor
- **Schedule**: Daily at 3:00 AM UTC
- **Function**: Process subscription renewals and generate invoices
- **Retry Logic**: 3 attempts with exponential backoff

### 2. Payment Retry Handler
- **Schedule**: Every 6 hours
- **Function**: Retry failed payments for past_due subscriptions
- **Grace Period**: 7 days before cancellation

### 3. Trial Expiry Processor
- **Schedule**: Daily at 2:00 AM UTC
- **Function**: Convert trials to paid subscriptions or cancel expired trials
- **Notifications**: Send reminders 3 days and 1 day before expiry

### 4. Analytics Aggregator
- **Schedule**: Daily at 4:00 AM UTC
- **Function**: Calculate MRR, churn rates, and subscription metrics
- **Caching**: Results cached in Redis for performance

## 📊 Webhooks

### MyFatoorah Webhook Endpoints

#### Payment Status Updates
```http
POST /api/webhooks/subscriptions/myfatoorah/payment-status
```

#### Subscription Status Updates
```http
POST /api/webhooks/subscriptions/myfatoorah/subscription-status
```

### Webhook Security
- HMAC signature verification using `MYFATOORAH_WEBHOOK_SECRET`
- Rate limiting: 100 requests per minute
- Automatic payment status verification via MyFatoorah API

## 📈 Analytics & Reporting

### Available Metrics
- **Monthly Recurring Revenue (MRR)**
- **Annual Recurring Revenue (ARR)**
- **Churn Rate**
- **Customer Lifetime Value (CLV)**
- **Trial Conversion Rate**
- **Revenue by Plan**
- **Subscription Growth Rate**

### Admin Analytics Endpoints
```http
GET /api/admin/subscription-analytics?period=monthly
GET /api/admin/subscription-revenue?startDate=2024-01-01&endDate=2024-12-31
GET /api/admin/subscription-metrics
```

## 🛡️ Security Features

### Authentication & Authorization
- JWT-based authentication for all endpoints
- Role-based access control (Admin, Vendor)
- Subscription ownership validation
- Rate limiting on sensitive endpoints

### Payment Security
- Webhook signature verification
- Payment status verification via MyFatoorah API
- Secure storage of payment method tokens
- PCI compliance for payment data

### Audit Logging
- Complete audit trail for all subscription actions
- Compliance-ready logging with 7-year retention
- Admin action tracking
- Payment event logging

## 🚨 Error Handling

### Custom Exceptions
- `SubscriptionNotFoundException`
- `PlanNotAvailableException`
- `PaymentMethodRequiredException`
- `SubscriptionAlreadyExistsException`
- `InvalidSubscriptionStatusException`

### Error Response Format
```json
{
  "success": false,
  "message": "Feature not available in current plan",
  "error": {
    "code": "FEATURE_ACCESS_DENIED",
    "details": "Advanced analytics requires Premium or Enterprise plan"
  }
}
```

## 🧪 Testing

### Running Tests
```bash
# Unit tests
npm run test

# Integration tests
npm run test:e2e

# Test subscription features
npm run test:subscriptions
```

### Test Coverage
- Minimum 90% code coverage required
- All payment processing scenarios covered
- Webhook event handling validation
- Subscription state transition testing

## 📚 API Documentation

Complete API documentation is available at `/api/docs` when the server is running.

### Key Endpoints Summary

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/vendor/subscriptions/plans` | List available plans |
| POST | `/api/vendor/subscriptions/checkout` | Create subscription |
| GET | `/api/vendor/subscription/features` | Get plan features |
| PUT | `/api/vendor/subscriptions/upgrade` | Upgrade plan |
| POST | `/api/vendor/subscriptions/cancel` | Cancel subscription |
| GET | `/api/admin/subscription-analytics` | Admin analytics |
| POST | `/api/webhooks/subscriptions/myfatoorah/payment-status` | Payment webhook |

## 🔧 Troubleshooting

### Common Issues

#### 1. Subscription Creation Fails
- Check MyFatoorah API credentials
- Verify payment method is valid
- Ensure vendor doesn't have existing active subscription

#### 2. Feature Access Denied
- Verify vendor has active subscription
- Check if feature is available in current plan
- Ensure subscription hasn't expired

#### 3. Webhook Processing Fails
- Verify webhook secret configuration
- Check webhook signature
- Ensure webhook URL is accessible

#### 4. Background Jobs Not Running
- Verify Redis connection
- Check BullMQ configuration
- Ensure cron jobs are enabled

### Debug Mode
Set `NODE_ENV=development` for detailed logging and error messages.

## 📞 Support

For technical support or questions about the subscription system:

1. Check the API documentation at `/api/docs`
2. Review the error logs for detailed error messages
3. Verify environment configuration
4. Test with MyFatoorah sandbox environment first

## 🔄 Updates & Maintenance

### Regular Maintenance Tasks
- Monitor subscription metrics and alerts
- Review failed payment reports
- Update subscription plan pricing as needed
- Monitor webhook processing success rates
- Review audit logs for compliance

### Version Updates
- Test new features in sandbox environment
- Update API documentation
- Run migration scripts for schema changes
- Update webhook endpoints if needed

---

**Last Updated**: December 2024  
**Version**: 1.0.0  
**Status**: Production Ready ✅