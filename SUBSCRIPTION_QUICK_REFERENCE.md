# 🚀 Subscription Module - Quick Reference Guide

## 📋 **Essential Information**

### **Key Files & Locations**
```
src/subscriptions/
├── controllers/
│   ├── vendor-subscriptions.controller.ts          # Main vendor subscription API
│   ├── vendor-payment-dashboard.controller.ts      # Payment status & completion
│   ├── vendor-payment-methods.controller.ts        # Payment method management
│   ├── vendor-tokenized-payments.controller.ts     # Tokenization & recurring
│   ├── admin-payment-management.controller.ts      # Admin analytics & management
│   └── subscription-webhooks.controller.ts         # MyFatoorah webhooks
├── services/
│   ├── subscriptions.service.ts                    # Core subscription logic
│   ├── billing-processor.service.ts                # Automated billing & trials
│   ├── payment-verification.service.ts             # Payment verification
│   ├── idempotent-webhook.service.ts              # Webhook processing
│   ├── payment-polling.service.ts                 # Backup payment verification
│   ├── invoices.service.ts                        # Invoice management
│   └── payment-methods.service.ts                 # Payment method CRUD
└── schemas/
    ├── vendor-subscription.schema.ts               # Main subscription model
    ├── subscription-plan.schema.ts                 # Plan definitions
    ├── payment-method.schema.ts                    # Payment methods
    ├── invoice.schema.ts                           # Billing invoices
    └── subscription-audit-log.schema.ts            # Audit trail

src/payments/
├── myfatoorah.service.ts                           # Main MyFatoorah integration
├── services/
│   ├── myfatoorah-tokenization.service.ts         # Payment tokenization
│   └── myfatoorah-recurring-payment.service.ts    # Recurring subscriptions
└── myfatoorah.controller.ts                       # Payment endpoints
```

---

## 🔌 **Most Used API Endpoints**

### **Vendor Endpoints**
```http
# Get subscription plans
GET /api/vendor/subscriptions/plans

# Create subscription
POST /api/vendor/subscriptions/checkout
{
  "planId": "plan_id",
  "billingCycle": "monthly",
  "billingStrategy": "current",
  "autoRenew": true,
  "paymentMethodId": 2,
  "customerInfo": {
    "name": "Vendor Name",
    "email": "vendor@example.com",
    "mobile": "+96512345678"
  }
}

# Get current subscription
GET /api/vendor/subscriptions

# Check feature access
GET /api/vendor/subscription/features/check/advanced_analytics

# Get pending payment
GET /api/vendor/payment-dashboard/pending-payment

# Complete payment
POST /api/vendor/payment-dashboard/complete-payment/:subscriptionId
```

### **Admin Endpoints**
```http
# System health check
GET /api/admin/payment-management/health-check

# Get analytics
GET /api/admin/payment-management/analytics

# Get all subscriptions
GET /api/admin/subscriptions?status=active&page=1&limit=10

# Get payment statistics
GET /api/admin/payment-management/payment-statistics
```

---

## 🔄 **Payment Flow Summary**

### **Three Payment Methods**

#### **1. Current Strategy (Manual Billing)**
```
Trial → Expiration → Payment URL → Vendor Pays → Webhook → Active
Billing → Invoice → Payment URL → Vendor Pays → Webhook → Renewed
```

#### **2. Tokenization (Direct Charging)**
```
Create Token → Store Token → Direct Payment → Immediate Processing → Active
```

#### **3. MyFatoorah Recurring (Automated)**
```
Create Recurring → MyFatoorah Auto-Bills → Webhook → Subscription Updated
```

---

## 🛠️ **Key Services & Methods**

### **SubscriptionsService**
```typescript
// Create subscription
await subscriptionsService.createSubscription(vendorId, createDto, userId);

// Check feature access
await subscriptionsService.checkFeatureAccess(vendorId, 'advanced_analytics');

// Update subscription status
await subscriptionsService.updateSubscriptionStatus(subscriptionId, status, reason, triggeredBy);

// Get vendor subscription
await subscriptionsService.getSubscriptionByVendor(vendorId);
```

### **BillingProcessorService**
```typescript
// Process daily billing (cron job)
await billingProcessorService.processDailyBilling();

// Process trial expirations (cron job)
await billingProcessorService.processTrialExpirations();

// Get billing statistics
await billingProcessorService.getBillingStatistics(dateFrom, dateTo);
```

### **PaymentVerificationService**
```typescript
// Verify payment status
await paymentVerificationService.verifyPaymentStatus(invoiceId);

// Update subscription on payment success
await paymentVerificationService.updateSubscriptionOnPaymentSuccess(subscription, paymentData);
```

---

## 📊 **Database Schema Quick Reference**

### **VendorSubscription**
```typescript
{
  vendor_id: string,
  plan_id: ObjectId,
  status: 'trialing' | 'active' | 'past_due' | 'cancelled' | 'expired',
  billing_cycle: 'monthly' | 'yearly',
  billing_strategy: 'current' | 'myfatoorah_recurring',
  next_billing_date: Date,
  pending_payment_url?: string,
  pending_payment_invoice_id?: string,
  myfatoorah_subscription_id?: string,
  // ... other fields
}
```

### **SubscriptionPlan**
```typescript
{
  name_en: string,
  plan_type: 'Basic' | 'Premium' | 'Enterprise',
  monthly_price: number,
  yearly_price: number,
  features: {
    max_products: number,
    advanced_analytics: boolean,
    priority_support: boolean,
    // ... other features
  }
}
```

---

## ⚙️ **Environment Variables**

### **Required**
```env
MYFATOORAH_API_KEY=your_api_key
MYFATOORAH_WEBHOOK_SECRET=your_webhook_secret
MYFATOORAH_API_BASE_URL=https://api.myfatoorah.com
MONGODB_URI=mongodb://localhost:27017/buzoku
REDIS_URL=redis://localhost:6379
JWT_SECRET=your_jwt_secret
```

### **Optional**
```env
DEFAULT_BILLING_STRATEGY=current
TRIAL_PERIOD_DAYS=7
ENABLE_TOKENIZATION=true
ENABLE_RECURRING_PAYMENTS=true
```

---

## 🔧 **Common Tasks**

### **Create New Subscription Plan**
```typescript
const plan = await this.subscriptionPlanModel.create({
  name_en: 'Premium Plan',
  name_ar: 'الخطة المميزة',
  plan_type: 'Premium',
  monthly_price: 79.99,
  yearly_price: 799.99,
  currency: 'KWD',
  features: {
    max_products: -1, // unlimited
    advanced_analytics: true,
    priority_support: true,
  },
  is_active: true,
});
```

### **Check Feature Access in Controller**
```typescript
@Get('advanced-feature')
@UseGuards(JwtAuthGuard, VendorGuard, FeatureGuard)
@RequireFeature('advanced_analytics')
async getAdvancedFeature(@GetUser() user: any) {
  // Feature access automatically validated by guard
  return this.someService.getAdvancedData(user.id);
}
```

### **Process Webhook**
```typescript
// In webhook controller
const eventKey = `payment_${webhookData.Data.InvoiceId}_${webhookData.EventType}`;
const result = await this.idempotentWebhookService.processWebhook(
  eventKey,
  webhookData,
  async (data) => this.processPaymentUpdate(data)
);
```

---

## 🚨 **Troubleshooting Quick Fixes**

### **Subscription Stuck in past_due**
```bash
# Check webhook processing
GET /api/admin/payment-management/webhook-statistics

# Check payment polling
GET /api/admin/payment-management/polling-statistics

# Manually verify payment
POST /api/admin/subscriptions/:id/verify-payment
```

### **Feature Access Not Working**
```typescript
// Check subscription status
const subscription = await subscriptionsService.getSubscriptionByVendor(vendorId);
console.log('Status:', subscription.status);
console.log('Plan features:', subscription.plan_id.features);

// Clear feature cache
await redisService.del(`vendor_features_${vendorId}`);
```

### **Billing Job Failed**
```bash
# Check cron job logs
docker logs container_name | grep "billing-processor"

# Manually run billing
POST /api/admin/payment-management/run-billing-job

# Check database connectivity
GET /api/admin/payment-management/health-check
```

---

## 📈 **Monitoring Endpoints**

### **Health & Status**
```http
GET /api/admin/payment-management/health-check
GET /api/admin/payment-management/payment-statistics
GET /api/admin/payment-management/webhook-statistics
GET /api/admin/payment-management/polling-statistics
```

### **Analytics**
```http
GET /api/admin/payment-management/analytics?period=monthly
GET /api/admin/payment-management/revenue-metrics
GET /api/admin/payment-management/subscription-metrics
```

---

## 🧪 **Testing Commands**

```bash
# Run all tests
npm run test

# Run specific test
npm run test -- subscriptions.service.spec.ts

# Run production readiness test
node test-production-readiness.js

# Run MyFatoorah integration test
node test-myfatoorah-integration.js
```

---

## 🔐 **Security Checklist**

- [ ] Webhook signature verification enabled
- [ ] Payment verification with API (never trust webhook alone)
- [ ] Rate limiting on sensitive endpoints
- [ ] Input validation on all DTOs
- [ ] JWT authentication on all endpoints
- [ ] Role-based access control (Vendor/Admin)
- [ ] Audit logging for all operations

---

## 📞 **Emergency Contacts**

- **Payment Issues**: Check webhook processing first
- **Billing Failures**: Check cron job logs and database connectivity
- **Feature Access**: Verify subscription status and plan features
- **Performance Issues**: Check health endpoints and database indexes

---

## 🎯 **Production Deployment Checklist**

- [ ] Environment variables configured
- [ ] Database indexes created
- [ ] MyFatoorah webhooks configured
- [ ] Cron jobs scheduled
- [ ] Health checks responding
- [ ] Monitoring alerts configured
- [ ] SSL certificates installed
- [ ] Backup procedures in place

---

**Quick Reference Version**: 1.0.0  
**Last Updated**: December 2024  
**For Full Documentation**: See `SUBSCRIPTION_MODULE_DOCUMENTATION.md`