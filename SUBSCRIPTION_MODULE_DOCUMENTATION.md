# 📚 Subscription Module - Complete Developer Documentation

## 🎯 **Table of Contents**

1. [Overview & Architecture](#overview--architecture)
2. [Features & Capabilities](#features--capabilities)
3. [Database Schema](#database-schema)
4. [API Endpoints](#api-endpoints)
5. [Payment Flows](#payment-flows)
6. [Services & Components](#services--components)
7. [Configuration](#configuration)
8. [Testing](#testing)
9. [Deployment](#deployment)
10. [Troubleshooting](#troubleshooting)
11. [Examples & Code Samples](#examples--code-samples)

---

## 🏗️ **Overview & Architecture**

### **System Overview**
The Subscription Module is a comprehensive subscription management system for the Buzoku marketplace platform. It supports multi-tier subscription plans for vendors with flexible payment processing through MyFatoorah integration.

### **Architecture Diagram**
```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Vendor App    │    │   Admin Panel   │    │  MyFatoorah     │
│                 │    │                 │    │  Gateway        │
└─────────┬───────┘    └─────────┬───────┘    └─────────┬───────┘
          │                      │                      │
          ▼                      ▼                      ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Subscription Module                          │
├─────────────────┬─────────────────┬─────────────────────────────┤
│   Controllers   │    Services     │         Schemas             │
├─────────────────┼─────────────────┼─────────────────────────────┤
│ • Vendor        │ • Subscriptions │ • VendorSubscription        │
│ • Admin         │ • Billing       │ • SubscriptionPlan          │
│ • Webhooks      │ • Payments      │ • PaymentMethod             │
│ • Tokenized     │ • Verification  │ • Invoice                   │
│ • Dashboard     │ • Polling       │ • AuditLog                  │
└─────────────────┴─────────────────┴─────────────────────────────┘
          │                      │                      │
          ▼                      ▼                      ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│    MongoDB      │    │     Redis       │    │   Job Queue     │
│   Database      │    │    Cache        │    │   (BullMQ)      │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

### **Core Components**
- **Controllers**: Handle HTTP requests and responses
- **Services**: Business logic and external integrations
- **Schemas**: Database models and validation
- **Jobs**: Background processing and cron tasks
- **Guards**: Authentication and authorization
- **DTOs**: Data transfer objects for API validation

---

## 🚀 **Features & Capabilities**

### **✅ Subscription Management**
- Multi-tier subscription plans (Basic, Premium, Enterprise)
- Flexible billing cycles (Monthly, Yearly)
- Trial periods with automatic conversion
- Plan upgrades and downgrades with prorated billing
- Subscription cancellation and reactivation

### **✅ Payment Processing**
- **Three Payment Methods**:
  1. **Current Implementation**: Manual billing with one-time payments
  2. **Tokenization**: Stored payment methods with direct charging
  3. **Recurring Payments**: Fully automated MyFatoorah recurring billing

### **✅ Feature Access Control**
- Plan-based feature restrictions
- Product count limits per plan
- Real-time feature validation
- Automatic feature enablement on payment success

### **✅ Billing & Invoicing**
- Automated invoice generation
- Prorated billing for plan changes
- Payment retry mechanisms with exponential backoff
- Grace periods for failed payments

### **✅ Security & Compliance**
- Webhook signature verification
- Payment verification with MyFatoorah API
- Complete audit trail for compliance
- Idempotent operations

### **✅ Monitoring & Analytics**
- Real-time subscription metrics
- Payment success/failure tracking
- Revenue analytics (MRR, ARR, Churn)
- Health checks and alerting

---

## 🗄️ **Database Schema**

### **Core Collections**

#### **1. subscription_plans**
```typescript
{
  _id: ObjectId,
  name_en: string,
  name_ar: string,
  slug: string,
  plan_type: 'Basic' | 'Premium' | 'Enterprise',
  monthly_price: number,
  yearly_price: number,
  currency: string,
  features: {
    max_products: number,
    basic_analytics: boolean,
    advanced_analytics: boolean,
    priority_support: boolean,
    custom_branding: boolean,
    api_access: boolean,
    white_label: boolean,
    dedicated_manager: boolean
  },
  is_active: boolean,
  sort_order: number,
  createdAt: Date,
  updatedAt: Date
}
```

#### **2. vendor_subscriptions**
```typescript
{
  _id: ObjectId,
  vendor_id: string,
  plan_id: ObjectId,
  status: 'trialing' | 'active' | 'past_due' | 'cancelled' | 'expired',
  billing_cycle: 'monthly' | 'yearly',
  billing_strategy: 'current' | 'myfatoorah_recurring',
  start_date: Date,
  trial_starts_at?: Date,
  trial_ends_at?: Date,
  current_period_start: Date,
  current_period_end: Date,
  next_billing_date?: Date,
  next_billing_amount: number,
  auto_renew: boolean,
  cancel_at_period_end: boolean,
  myfatoorah_subscription_id?: string,
  payment_method_id?: string,
  pending_payment_url?: string,
  pending_payment_invoice_id?: string,
  pending_payment_created_at?: Date,
  failed_payment_count: number,
  last_payment_attempt?: Date,
  grace_period_end?: Date,
  metadata?: Record<string, any>,
  created_by: string,
  createdAt: Date,
  updatedAt: Date
}
```

#### **3. payment_methods**
```typescript
{
  _id: ObjectId,
  vendor_id: string,
  type: 'CREDIT_CARD' | 'BANK_TRANSFER' | 'DIGITAL_WALLET',
  myfatoorah_payment_method_id: string,
  myfatoorah_token?: string,
  myfatoorah_token_id?: string,
  card_details?: {
    last_four: string,
    brand: string,
    exp_month: number,
    exp_year: number,
    holder_name?: string
  },
  is_default: boolean,
  is_active: boolean,
  created_by: string,
  createdAt: Date,
  updatedAt: Date
}
```

#### **4. invoices**
```typescript
{
  _id: ObjectId,
  subscription_id: ObjectId,
  vendor_id: string,
  invoice_number: string,
  status: 'draft' | 'open' | 'paid' | 'failed' | 'cancelled',
  amount_subtotal: number,
  amount_tax: number,
  amount_total: number,
  currency: string,
  billing_period_start: Date,
  billing_period_end: Date,
  due_date: Date,
  myfatoorah_invoice_id?: string,
  myfatoorah_payment_id?: string,
  paid_at?: Date,
  created_by: string,
  createdAt: Date,
  updatedAt: Date
}
```

#### **5. subscription_audit_logs**
```typescript
{
  _id: ObjectId,
  subscription_id?: string,
  vendor_id?: string,
  action: string,
  description: string,
  source: 'user' | 'system' | 'webhook' | 'job',
  metadata?: Record<string, any>,
  external_reference_id?: string,
  ip_address?: string,
  user_agent?: string,
  createdAt: Date
}
```

### **Database Indexes**
```javascript
// Performance indexes
db.vendor_subscriptions.createIndex({ "vendor_id": 1, "status": 1 })
db.vendor_subscriptions.createIndex({ "next_billing_date": 1, "status": 1 })
db.vendor_subscriptions.createIndex({ "pending_payment_invoice_id": 1 })
db.vendor_subscriptions.createIndex({ "billing_strategy": 1 })
db.payment_methods.createIndex({ "vendor_id": 1, "is_active": 1 })
db.payment_methods.createIndex({ "myfatoorah_token": 1 })
db.subscription_audit_logs.createIndex({ "metadata.webhookEventKey": 1 })
db.subscription_audit_logs.createIndex({ "action": 1, "createdAt": -1 })
db.invoices.createIndex({ "subscription_id": 1, "status": 1 })
db.subscription_plans.createIndex({ "slug": 1 }, { unique: true })
```

---

## 🔌 **API Endpoints**

### **Vendor Endpoints**

#### **Subscription Management**
```http
# Get available subscription plans
GET /api/vendor/subscriptions/plans

# Create new subscription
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

# Upgrade subscription plan
PUT /api/vendor/subscriptions/upgrade
{
  "newPlanId": "premium_plan_id",
  "newBillingCycle": "yearly",
  "prorationBehavior": "immediate"
}

# Cancel subscription
POST /api/vendor/subscriptions/cancel
{
  "cancelationType": "immediate",
  "reason": "No longer needed"
}

# Reactivate subscription
POST /api/vendor/subscriptions/reactivate
{
  "planId": "plan_id",
  "billingCycle": "monthly"
}
```

#### **Feature Access**
```http
# Get plan features
GET /api/vendor/subscription/features

# Check specific feature
GET /api/vendor/subscription/features/check/advanced_analytics

# Check product limit
GET /api/vendor/subscription/features/product-limit
```

#### **Payment Methods**
```http
# Get payment methods
GET /api/vendor/payment-methods

# Create payment method
POST /api/vendor/payment-methods
{
  "type": "CREDIT_CARD",
  "myfatoorah_payment_method_id": "2",
  "card_details": {
    "last_four": "1234",
    "brand": "visa",
    "exp_month": 12,
    "exp_year": 2025,
    "holder_name": "Card Holder"
  },
  "is_default": true
}

# Update payment method
PUT /api/vendor/payment-methods/:id

# Delete payment method
DELETE /api/vendor/payment-methods/:id
```

#### **Payment Dashboard**
```http
# Get pending payment
GET /api/vendor/payment-dashboard/pending-payment

# Complete payment
POST /api/vendor/payment-dashboard/complete-payment/:subscriptionId

# Get subscription status
GET /api/vendor/payment-dashboard/subscription-status

# Get payment history
GET /api/vendor/payment-dashboard/payment-history
```

#### **Tokenized Payments**
```http
# Create payment token
POST /api/vendor/tokenized-payments/create-token
{
  "customerName": "Vendor Name",
  "customerEmail": "vendor@example.com",
  "paymentMethodId": 2,
  "cardNumber": "4111111111111111",
  "expiryMonth": "12",
  "expiryYear": "2025",
  "securityCode": "123",
  "saveToken": true
}

# Get stored tokens
GET /api/vendor/tokenized-payments/tokens

# Process subscription payment with token
POST /api/vendor/tokenized-payments/process-subscription-payment/:subscriptionId

# Create recurring subscription
POST /api/vendor/tokenized-payments/create-recurring-subscription
{
  "subscriptionId": "subscription_id",
  "useStoredToken": true,
  "tokenId": "token_id"
}

# Get recurring subscriptions
GET /api/vendor/tokenized-payments/recurring-subscriptions

# Cancel recurring subscription
PUT /api/vendor/tokenized-payments/recurring-subscriptions/:recurringId/cancel
```

### **Admin Endpoints**

#### **Subscription Plans Management**
```http
# Get all subscription plans
GET /api/admin/subscription-plans

# Create subscription plan
POST /api/admin/subscription-plans
{
  "name_en": "Premium Plan",
  "name_ar": "الخطة المميزة",
  "plan_type": "Premium",
  "monthly_price": 79.99,
  "yearly_price": 799.99,
  "currency": "KWD",
  "features": {
    "max_products": -1,
    "basic_analytics": true,
    "advanced_analytics": true,
    "priority_support": true,
    "custom_branding": true
  }
}

# Update subscription plan
PUT /api/admin/subscription-plans/:id

# Toggle plan status
PUT /api/admin/subscription-plans/:id/toggle-status

# Delete subscription plan
DELETE /api/admin/subscription-plans/:id
```

#### **Subscription Management**
```http
# Get all subscriptions
GET /api/admin/subscriptions?status=active&page=1&limit=10

# Get subscription by ID
GET /api/admin/subscriptions/:id

# Update subscription
PUT /api/admin/subscriptions/:id
{
  "status": "active",
  "next_billing_date": "2024-02-01T00:00:00.000Z"
}

# Cancel subscription
POST /api/admin/subscriptions/:id/cancel
{
  "reason": "Admin cancellation",
  "refund_amount": 50.00
}
```

#### **Analytics & Reporting**`
``http
# Get subscription analytics
GET /api/admin/payment-management/analytics?period=monthly&startDate=2024-01-01&endDate=2024-12-31

# Get revenue metrics
GET /api/admin/payment-management/revenue-metrics?period=monthly

# Get subscription metrics
GET /api/admin/payment-management/subscription-metrics

# Get payment statistics
GET /api/admin/payment-management/payment-statistics

# Get webhook statistics
GET /api/admin/payment-management/webhook-statistics

# Get polling statistics
GET /api/admin/payment-management/polling-statistics

# System health check
GET /api/admin/payment-management/health-check
```

### **Webhook Endpoints**

#### **MyFatoorah Webhooks**
```http
# Payment status webhook
POST /api/webhooks/subscriptions/myfatoorah/payment-status
Headers:
  MyFatoorah-Signature: sha256=signature_hash
  Content-Type: application/json

# Recurring payment execution webhook
POST /api/webhooks/subscriptions/myfatoorah/recurring-execution
Headers:
  MyFatoorah-Signature: sha256=signature_hash
  Content-Type: application/json
```

---

## 🔄 **Payment Flows**

### **Flow 1: Trial Subscription Creation**

```mermaid
sequenceDiagram
    participant V as Vendor
    participant API as Subscription API
    participant DB as Database
    participant MF as MyFatoorah

    V->>API: POST /vendor/subscriptions/checkout
    API->>DB: Create subscription (status: trialing)
    API->>DB: Set trial_ends_at (7 days)
    API->>V: Return subscription details
    
    Note over API: Daily cron job checks trial expiration
    API->>DB: Find expired trials
    API->>MF: Create payment for trial conversion
    MF->>API: Return checkout URL
    API->>DB: Update subscription (status: past_due)
    API->>V: Send payment notification
    
    V->>MF: Complete payment
    MF->>API: Webhook: Payment successful
    API->>DB: Update subscription (status: active)
    API->>DB: Enable plan features
```

### **Flow 2: Recurring Billing (Current Strategy)**

```mermaid
sequenceDiagram
    participant Cron as Cron Job
    participant API as Billing Service
    participant DB as Database
    participant MF as MyFatoorah
    participant V as Vendor

    Cron->>API: Daily billing processor (3:00 AM)
    API->>DB: Find subscriptions due for billing
    API->>DB: Generate invoice for billing period
    API->>MF: Create payment request
    MF->>API: Return checkout URL
    API->>DB: Store pending payment URL
    API->>V: Send payment notification
    
    V->>MF: Complete payment
    MF->>API: Webhook: Payment successful
    API->>DB: Update subscription billing dates
    API->>DB: Mark invoice as paid
    API->>DB: Log audit trail
```

### **Flow 3: Tokenized Payment**

```mermaid
sequenceDiagram
    participant V as Vendor
    participant API as Tokenization API
    participant DB as Database
    participant MF as MyFatoorah

    V->>API: POST /tokenized-payments/create-token
    API->>MF: Create payment token
    MF->>API: Return token details
    API->>DB: Store payment method with token
    API->>V: Return success

    V->>API: POST /tokenized-payments/process-subscription-payment
    API->>MF: Execute direct payment with token
    MF->>API: Return payment result
    API->>DB: Update subscription status
    API->>DB: Enable plan features
    API->>V: Return payment success
```

### **Flow 4: MyFatoorah Recurring Subscription**

```mermaid
sequenceDiagram
    participant V as Vendor
    participant API as Recurring API
    participant DB as Database
    participant MF as MyFatoorah

    V->>API: POST /tokenized-payments/create-recurring-subscription
    API->>MF: Create recurring subscription
    MF->>API: Return recurring subscription ID
    API->>DB: Store myfatoorah_subscription_id
    API->>V: Return success

    Note over MF: MyFatoorah executes recurring payment
    MF->>API: Webhook: Recurring payment executed
    API->>MF: Verify payment status
    API->>DB: Update subscription billing dates
    API->>DB: Create invoice record
    API->>DB: Log audit trail
```

### **Flow 5: Plan Upgrade with Proration**

```mermaid
sequenceDiagram
    participant V as Vendor
    participant API as Subscription API
    participant DB as Database
    participant MF as MyFatoorah

    V->>API: PUT /vendor/subscriptions/upgrade
    API->>DB: Calculate prorated amount
    API->>MF: Create payment for difference
    MF->>API: Return checkout URL
    API->>V: Return payment URL

    V->>MF: Complete payment
    MF->>API: Webhook: Payment successful
    API->>DB: Update subscription plan
    API->>DB: Update billing dates
    API->>DB: Enable new plan features
    API->>V: Send upgrade confirmation
```

---

## 🛠️ **Services & Components**

### **Core Services**

#### **1. SubscriptionsService**
```typescript
// Location: src/subscriptions/services/subscriptions.service.ts
// Purpose: Main subscription business logic

class SubscriptionsService {
  // Subscription lifecycle management
  async createSubscription(createDto: CreateSubscriptionDto): Promise<VendorSubscriptionDocument>
  async updateSubscriptionPlan(subscriptionId: string, updateDto: UpdateSubscriptionPlanDto): Promise<VendorSubscriptionDocument>
  async cancelSubscription(subscriptionId: string, cancelDto: CancelSubscriptionDto): Promise<VendorSubscriptionDocument>
  async reactivateSubscription(subscriptionId: string, reactivateDto: ReactivateSubscriptionDto): Promise<VendorSubscriptionDocument>
  
  // Feature access control
  async checkFeatureAccess(vendorId: string, feature: string): Promise<boolean>
  async getVendorFeatures(vendorId: string): Promise<SubscriptionFeatures>
  async checkProductLimit(vendorId: string): Promise<{ allowed: boolean; current: number; limit: number }>
  
  // Status management
  async updateSubscriptionStatus(subscriptionId: string, status: SubscriptionStatus, reason?: string, triggeredBy?: string): Promise<void>
  async getSubscriptionByVendor(vendorId: string): Promise<VendorSubscriptionDocument>
}
```

#### **2. BillingProcessorService**
```typescript
// Location: src/subscriptions/services/billing-processor.service.ts
// Purpose: Automated billing and payment processing

class BillingProcessorService {
  // Daily billing operations
  async processDailyBilling(): Promise<BillingProcessorResult>
  async processTrialExpirations(): Promise<TrialExpirationResult>
  
  // Payment processing
  private async processSubscriptionRenewal(subscription: VendorSubscriptionDocument): Promise<{ success: boolean; error?: string }>
  private async collectPaymentForInvoice(invoice: InvoiceDocument, subscription: VendorSubscriptionDocument, plan: SubscriptionPlanDocument): Promise<PaymentResult>
  
  // Statistics and monitoring
  async getBillingStatistics(dateFrom?: Date, dateTo?: Date): Promise<BillingStatistics>
}
```

#### **3. PaymentVerificationService**
```typescript
// Location: src/subscriptions/services/payment-verification.service.ts
// Purpose: Payment verification and validation

class PaymentVerificationService {
  // Payment verification
  async verifyPaymentStatus(invoiceId: string): Promise<PaymentVerificationResult>
  async verifyAndUpdateSubscription(subscriptionId: string, paymentReference: string): Promise<VerificationResult>
  
  // Subscription updates
  async updateSubscriptionOnPaymentSuccess(subscription: VendorSubscriptionDocument, paymentData: any): Promise<void>
  async updateSubscriptionOnPaymentFailure(subscription: VendorSubscriptionDocument, error: string): Promise<void>
}
```

#### **4. IdempotentWebhookService**
```typescript
// Location: src/subscriptions/services/idempotent-webhook.service.ts
// Purpose: Webhook processing with idempotency

class IdempotentWebhookService {
  // Webhook processing
  async processWebhook(eventKey: string, eventData: any, processor: (data: any) => Promise<any>): Promise<WebhookProcessingResult>
  
  // Idempotency management
  private async isEventProcessed(eventKey: string): Promise<boolean>
  private async markEventAsProcessed(eventKey: string, result: any): Promise<void>
}
```

#### **5. PaymentPollingService**
```typescript
// Location: src/subscriptions/services/payment-polling.service.ts
// Purpose: Backup payment verification through polling

class PaymentPollingService {
  // Polling operations
  async pollPendingPayments(): Promise<PollingResult>
  async pollSpecificPayment(subscriptionId: string): Promise<PaymentStatus>
  
  // Statistics
  async getPollingStatistics(): Promise<PollingStatistics>
}
```

### **MyFatoorah Integration Services**

#### **1. MyFatoorahTokenizationService**
```typescript
// Location: src/payments/services/myfatoorah-tokenization.service.ts
// Purpose: Payment tokenization for stored payment methods

class MyFatoorahTokenizationService {
  // Token management
  async createPaymentToken(tokenData: CreateTokenDto): Promise<TokenCreationResult>
  async executeDirectPayment(paymentData: DirectPaymentDto): Promise<PaymentResult>
  
  // Token operations
  async getStoredTokens(vendorId: string): Promise<StoredToken[]>
  async deleteToken(tokenId: string): Promise<void>
}
```

#### **2. MyFatoorahRecurringPaymentService**
```typescript
// Location: src/payments/services/myfatoorah-recurring-payment.service.ts
// Purpose: MyFatoorah native recurring subscriptions

class MyFatoorahRecurringPaymentService {
  // Recurring subscription management
  async createRecurringPayment(recurringData: CreateRecurringDto): Promise<RecurringCreationResult>
  async cancelRecurringPayment(recurringId: string): Promise<CancellationResult>
  
  // Webhook processing
  async processRecurringPaymentWebhook(webhookData: any): Promise<WebhookResult>
  async updateSubscriptionFromRecurringPayment(subscriptionId: string, recurringData: any): Promise<void>
}
```

### **Supporting Services**

#### **1. InvoicesService**
```typescript
// Location: src/subscriptions/services/invoices.service.ts
// Purpose: Invoice generation and management

class InvoicesService {
  // Invoice operations
  async generateInvoiceForBillingPeriod(subscriptionId: string, periodStart: Date, periodEnd: Date, createdBy: string): Promise<InvoiceDocument>
  async updateInvoiceStatus(invoiceId: string, status: InvoiceStatus, metadata?: any): Promise<void>
  
  // Invoice queries
  async getInvoicesBySubscription(subscriptionId: string): Promise<InvoiceDocument[]>
  async getInvoiceById(invoiceId: string): Promise<InvoiceDocument>
}
```

#### **2. PaymentMethodsService**
```typescript
// Location: src/subscriptions/services/payment-methods.service.ts
// Purpose: Payment method management

class PaymentMethodsService {
  // Payment method CRUD
  async createPaymentMethod(vendorId: string, methodData: CreatePaymentMethodDto): Promise<PaymentMethodDocument>
  async updatePaymentMethod(methodId: string, updateData: UpdatePaymentMethodDto): Promise<PaymentMethodDocument>
  async deletePaymentMethod(methodId: string): Promise<void>
  
  // Payment method queries
  async getPaymentMethodsByVendor(vendorId: string): Promise<PaymentMethodDocument[]>
  async getDefaultPaymentMethod(vendorId: string): Promise<PaymentMethodDocument>
}
```

---

## ⚙️ **Configuration**

### **Environment Variables**

#### **Required Configuration**
```env
# MyFatoorah Configuration
MYFATOORAH_API_KEY=your_production_api_key
MYFATOORAH_WEBHOOK_SECRET=your_webhook_secret
MYFATOORAH_API_BASE_URL=https://api.myfatoorah.com
MYFATOORAH_TEST_MODE=false

# Database Configuration
MONGODB_URI=mongodb://localhost:27017/buzoku
REDIS_URL=redis://localhost:6379

# JWT Configuration
JWT_SECRET=your_jwt_secret
JWT_EXPIRES_IN=7d

# Application Configuration
NODE_ENV=production
PORT=3000
API_PREFIX=api
```

#### **Optional Configuration**
```env
# Billing Configuration
DEFAULT_BILLING_STRATEGY=current
TRIAL_PERIOD_DAYS=7
GRACE_PERIOD_DAYS=7
MAX_PAYMENT_RETRIES=3

# Feature Flags
ENABLE_TOKENIZATION=true
ENABLE_RECURRING_PAYMENTS=true
ENABLE_PRORATION=true
ENABLE_SMS_NOTIFICATIONS=true

# Monitoring Configuration
ENABLE_HEALTH_CHECKS=true
ENABLE_METRICS_COLLECTION=true
LOG_LEVEL=info

# Cron Job Configuration
BILLING_CRON_SCHEDULE=0 3 * * *
TRIAL_EXPIRATION_CRON_SCHEDULE=0 2 * * *
PAYMENT_POLLING_CRON_SCHEDULE=*/15 * * * *
```

### **Module Configuration**

#### **SubscriptionsModule**
```typescript
// Location: src/subscriptions/subscriptions.module.ts

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: VendorSubscription.name, schema: VendorSubscriptionSchema },
      { name: SubscriptionPlan.name, schema: SubscriptionPlanSchema },
      { name: PaymentMethod.name, schema: PaymentMethodSchema },
      { name: Invoice.name, schema: InvoiceSchema },
      { name: SubscriptionAuditLog.name, schema: SubscriptionAuditLogSchema },
    ]),
    BullModule.registerQueue({
      name: 'subscription-billing',
    }),
    PaymentsModule,
    forwardRef(() => UsersModule),
  ],
  controllers: [
    VendorSubscriptionsController,
    VendorPaymentDashboardController,
    VendorPaymentMethodsController,
    VendorTokenizedPaymentsController,
    AdminPaymentManagementController,
    SubscriptionWebhooksController,
  ],
  providers: [
    SubscriptionsService,
    BillingProcessorService,
    PaymentVerificationService,
    IdempotentWebhookService,
    PaymentPollingService,
    InvoicesService,
    PaymentMethodsService,
  ],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
```

### **Cron Jobs Configuration**

#### **Scheduled Tasks**
```typescript
// Location: src/subscriptions/jobs/subscription-jobs.service.ts

@Injectable()
export class SubscriptionJobsService {
  // Trial expiration check - Daily at 2:00 AM UTC
  @Cron('0 2 * * *', {
    name: 'process-trial-expirations',
    timeZone: 'UTC',
  })
  async handleTrialExpirations() {
    await this.billingProcessorService.processTrialExpirations();
  }

  // Daily billing - Daily at 3:00 AM UTC
  @Cron('0 3 * * *', {
    name: 'process-daily-billing',
    timeZone: 'UTC',
  })
  async handleDailyBilling() {
    await this.billingProcessorService.processDailyBilling();
  }

  // Payment polling - Every 15 minutes
  @Cron('*/15 * * * *', {
    name: 'poll-pending-payments',
    timeZone: 'UTC',
  })
  async handlePaymentPolling() {
    await this.paymentPollingService.pollPendingPayments();
  }

  // Analytics update - Daily at 4:00 AM UTC
  @Cron('0 4 * * *', {
    name: 'update-analytics',
    timeZone: 'UTC',
  })
  async handleAnalyticsUpdate() {
    // Update cached analytics data
  }
}
```

---

## 🧪 **Testing**

### **Test Structure**
```
tests/
├── unit/
│   ├── services/
│   │   ├── subscriptions.service.spec.ts
│   │   ├── billing-processor.service.spec.ts
│   │   ├── payment-verification.service.spec.ts
│   │   └── idempotent-webhook.service.spec.ts
│   └── controllers/
│       ├── vendor-subscriptions.controller.spec.ts
│       └── admin-payment-management.controller.spec.ts
├── integration/
│   ├── subscription-flows.spec.ts
│   ├── myfatoorah-integration.spec.ts
│   └── webhook-processing.spec.ts
└── e2e/
    ├── subscription-lifecycle.e2e-spec.ts
    └── payment-processing.e2e-spec.ts
```

### **Test Examples**

#### **Unit Test Example**
```typescript
// tests/unit/services/subscriptions.service.spec.ts

describe('SubscriptionsService', () => {
  let service: SubscriptionsService;
  let mockSubscriptionModel: Model<VendorSubscriptionDocument>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubscriptionsService,
        {
          provide: getModelToken(VendorSubscription.name),
          useValue: mockSubscriptionModel,
        },
      ],
    }).compile();

    service = module.get<SubscriptionsService>(SubscriptionsService);
  });

  describe('createSubscription', () => {
    it('should create a trial subscription', async () => {
      const createDto: CreateSubscriptionDto = {
        planId: 'plan_id',
        billingCycle: BillingCycle.MONTHLY,
        billingStrategy: 'current',
        autoRenew: true,
      };

      const result = await service.createSubscription('vendor_id', createDto, 'user_id');

      expect(result.status).toBe(SubscriptionStatus.TRIALING);
      expect(result.trial_ends_at).toBeDefined();
    });
  });

  describe('checkFeatureAccess', () => {
    it('should return true for allowed features', async () => {
      mockSubscriptionModel.findOne.mockResolvedValue({
        plan_id: {
          features: { advanced_analytics: true }
        }
      });

      const result = await service.checkFeatureAccess('vendor_id', 'advanced_analytics');

      expect(result).toBe(true);
    });
  });
});
```

#### **Integration Test Example**
```typescript
// tests/integration/subscription-flows.spec.ts

describe('Subscription Flows Integration', () => {
  let app: INestApplication;
  let subscriptionsService: SubscriptionsService;
  let billingProcessorService: BillingProcessorService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    subscriptionsService = moduleFixture.get<SubscriptionsService>(SubscriptionsService);
    billingProcessorService = moduleFixture.get<BillingProcessorService>(BillingProcessorService);
    
    await app.init();
  });

  describe('Trial to Paid Conversion', () => {
    it('should convert expired trial to paid subscription', async () => {
      // Create trial subscription
      const subscription = await subscriptionsService.createSubscription('vendor_id', {
        planId: 'basic_plan',
        billingCycle: BillingCycle.MONTHLY,
        billingStrategy: 'current',
        autoRenew: true,
      }, 'user_id');

      // Simulate trial expiration
      await subscriptionsService.updateSubscriptionStatus(
        subscription._id.toString(),
        SubscriptionStatus.TRIALING
      );

      // Process trial expirations
      const result = await billingProcessorService.processTrialExpirations();

      expect(result.processedTrials).toBe(1);
      expect(result.convertedToPaid).toBe(1);
    });
  });
});
```

### **Running Tests**

#### **Test Commands**
```bash
# Run all tests
npm run test

# Run unit tests
npm run test:unit

# Run integration tests
npm run test:integration

# Run e2e tests
npm run test:e2e

# Run tests with coverage
npm run test:cov

# Run specific test file
npm run test -- subscriptions.service.spec.ts

# Run tests in watch mode
npm run test:watch
```

#### **Test Configuration**
```javascript
// jest.config.js
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': 'ts-jest',
  },
  collectCoverageFrom: [
    '**/*.(t|j)s',
    '!**/*.spec.ts',
    '!**/*.interface.ts',
    '!**/*.dto.ts',
  ],
  coverageDirectory: '../coverage',
  testEnvironment: 'node',
  setupFilesAfterEnv: ['<rootDir>/../tests/setup.ts'],
};
```

---

## 🚀 **Deployment**

### **Production Deployment Checklist**

#### **✅ Pre-Deployment**
- [ ] Environment variables configured
- [ ] Database indexes created
- [ ] MyFatoorah webhooks configured
- [ ] SSL certificates installed
- [ ] Monitoring tools configured
- [ ] Backup procedures in place

#### **✅ Deployment Steps**
```bash
# 1. Build the application
npm run build

# 2. Run database migrations (if any)
npm run migration:run

# 3. Create database indexes
node scripts/create-indexes.js

# 4. Start the application
npm run start:prod

# 5. Verify health checks
curl https://yourapp.com/api/admin/payment-management/health-check
```

#### **✅ Post-Deployment**
- [ ] Verify all endpoints are responding
- [ ] Test webhook endpoints
- [ ] Verify cron jobs are running
- [ ] Check monitoring dashboards
- [ ] Test payment flows
- [ ] Verify database connections

### **Docker Deployment**

#### **Dockerfile**
```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY dist ./dist
COPY certs ./certs

EXPOSE 3000

CMD ["node", "dist/main"]
```

#### **Docker Compose**
```yaml
version: '3.8'

services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - MONGODB_URI=mongodb://mongo:27017/buzoku
      - REDIS_URL=redis://redis:6379
    depends_on:
      - mongo
      - redis

  mongo:
    image: mongo:6
    ports:
      - "27017:27017"
    volumes:
      - mongo_data:/data/db

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data

volumes:
  mongo_data:
  redis_data:
```

### **Kubernetes Deployment**

#### **Deployment YAML**
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: subscription-service
spec:
  replicas: 3
  selector:
    matchLabels:
      app: subscription-service
  template:
    metadata:
      labels:
        app: subscription-service
    spec:
      containers:
      - name: subscription-service
        image: buzoku/subscription-service:latest
        ports:
        - containerPort: 3000
        env:
        - name: NODE_ENV
          value: "production"
        - name: MONGODB_URI
          valueFrom:
            secretKeyRef:
              name: app-secrets
              key: mongodb-uri
        - name: MYFATOORAH_API_KEY
          valueFrom:
            secretKeyRef:
              name: app-secrets
              key: myfatoorah-api-key
        livenessProbe:
          httpGet:
            path: /api/admin/payment-management/health-check
            port: 3000
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /api/admin/payment-management/health-check
            port: 3000
          initialDelaySeconds: 5
          periodSeconds: 5
```

---

## 🔧 **Troubleshooting**

### **Common Issues**

#### **1. Payment Verification Failures**
```
Issue: Payments are not being verified correctly
Symptoms: Subscriptions stuck in past_due status

Troubleshooting:
1. Check MyFatoorah API credentials
2. Verify webhook signature validation
3. Check payment polling service logs
4. Validate MyFatoorah payment status API responses

Solution:
- Ensure MYFATOORAH_WEBHOOK_SECRET is correct
- Check webhook endpoint accessibility
- Verify payment polling is running every 15 minutes
```

#### **2. Webhook Processing Failures**
```
Issue: Webhooks are not being processed
Symptoms: Payments completed but subscriptions not updated

Troubleshooting:
1. Check webhook endpoint logs
2. Verify signature validation
3. Check idempotency service
4. Validate webhook payload structure

Solution:
- Ensure webhook endpoints are publicly accessible
- Verify HMAC signature calculation
- Check for duplicate event processing
```

#### **3. Billing Job Failures**
```
Issue: Daily billing jobs are failing
Symptoms: Subscriptions not being billed on time

Troubleshooting:
1. Check cron job logs
2. Verify database connectivity
3. Check MyFatoorah API rate limits
4. Validate subscription data integrity

Solution:
- Ensure cron jobs are properly scheduled
- Check database connection pool settings
- Implement exponential backoff for API calls
```

#### **4. Feature Access Issues**
```
Issue: Vendors can't access paid features
Symptoms: Feature checks returning false for paid subscriptions

Troubleshooting:
1. Check subscription status
2. Verify plan features configuration
3. Check feature access service logs
4. Validate subscription-plan relationships

Solution:
- Ensure subscription status is 'active'
- Verify plan features are properly configured
- Check database relationships integrity
```

### **Debugging Tools**

#### **Health Check Endpoint**
```http
GET /api/admin/payment-management/health-check

Response:
{
  "success": true,
  "message": "System health check completed",
  "data": {
    "database": "connected",
    "redis": "connected",
    "myfatoorah": "accessible",
    "cronJobs": "running",
    "webhookEndpoints": "accessible"
  }
}
```

#### **Statistics Endpoints**
```http
# Payment statistics
GET /api/admin/payment-management/payment-statistics

# Webhook statistics
GET /api/admin/payment-management/webhook-statistics

# Polling statistics
GET /api/admin/payment-management/polling-statistics
```

#### **Logging Configuration**
```typescript
// Configure detailed logging for debugging
const logger = new Logger('SubscriptionModule');

// Log levels: error, warn, log, debug, verbose
logger.debug('Processing subscription renewal', { subscriptionId });
logger.warn('Payment verification failed', { error, subscriptionId });
logger.error('Critical billing error', { error, context });
```

### **Performance Optimization**

#### **Database Optimization**
```javascript
// Ensure proper indexes are created
db.vendor_subscriptions.createIndex({ "vendor_id": 1, "status": 1 })
db.vendor_subscriptions.createIndex({ "next_billing_date": 1, "status": 1 })
db.payment_methods.createIndex({ "vendor_id": 1, "is_active": 1 })

// Use aggregation pipelines for complex queries
const pipeline = [
  { $match: { status: 'active' } },
  { $lookup: { from: 'subscription_plans', localField: 'plan_id', foreignField: '_id', as: 'plan' } },
  { $unwind: '$plan' },
  { $project: { vendor_id: 1, plan: 1, next_billing_date: 1 } }
];
```

#### **Caching Strategy**
```typescript
// Cache frequently accessed data
@Injectable()
export class CacheService {
  // Cache subscription plans (rarely change)
  async getSubscriptionPlans(): Promise<SubscriptionPlan[]> {
    const cacheKey = 'subscription_plans';
    let plans = await this.redisService.get(cacheKey);
    
    if (!plans) {
      plans = await this.planModel.find({ is_active: true }).exec();
      await this.redisService.setex(cacheKey, 3600, JSON.stringify(plans)); // 1 hour cache
    }
    
    return JSON.parse(plans);
  }

  // Cache vendor features (moderate change frequency)
  async getVendorFeatures(vendorId: string): Promise<SubscriptionFeatures> {
    const cacheKey = `vendor_features_${vendorId}`;
    let features = await this.redisService.get(cacheKey);
    
    if (!features) {
      features = await this.calculateVendorFeatures(vendorId);
      await this.redisService.setex(cacheKey, 300, JSON.stringify(features)); // 5 minute cache
    }
    
    return JSON.parse(features);
  }
}
```

---

## 📝 **Examples & Code Samples**

### **Complete Subscription Creation Example**

#### **Frontend Integration**
```typescript
// Frontend service for subscription management
class SubscriptionService {
  async createSubscription(planId: string, billingCycle: 'monthly' | 'yearly') {
    try {
      const response = await fetch('/api/vendor/subscriptions/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.getAuthToken()}`
        },
        body: JSON.stringify({
          planId,
          billingCycle,
          billingStrategy: 'current',
          autoRenew: true,
          paymentMethodId: 2, // Credit card
          customerInfo: {
            name: 'Vendor Name',
            email: 'vendor@example.com',
            mobile: '+96512345678'
          }
        })
      });

      const result = await response.json();
      
      if (result.success) {
        // Redirect to payment page
        window.location.href = result.data.checkoutUrl;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      console.error('Subscription creation failed:', error);
      throw error;
    }
  }

  async checkSubscriptionStatus() {
    const response = await fetch('/api/vendor/subscriptions', {
      headers: {
        'Authorization': `Bearer ${this.getAuthToken()}`
      }
    });

    return response.json();
  }
}
```

#### **Backend Controller Implementation**
```typescript
// Complete controller method with error handling
@Post('checkout')
@UseGuards(JwtAuthGuard, VendorGuard)
@ApiOperation({ summary: 'Create new subscription with payment' })
async createSubscriptionCheckout(
  @GetUser() user: any,
  @Body() createDto: CreateSubscriptionCheckoutDto,
): Promise<ApiResponse<SubscriptionCheckoutResponse>> {
  try {
    // Validate vendor doesn't have active subscription
    const existingSubscription = await this.subscriptionsService.getSubscriptionByVendor(user.id);
    if (existingSubscription && existingSubscription.status === SubscriptionStatus.ACTIVE) {
      throw new BadRequestException('Vendor already has an active subscription');
    }

    // Create subscription
    const subscription = await this.subscriptionsService.createSubscription(
      user.id,
      createDto,
      user.id
    );

    // Generate payment if not in trial
    let checkoutUrl: string | undefined;
    if (subscription.status !== SubscriptionStatus.TRIALING) {
      const paymentResult = await this.myFatoorahService.executePayment({
        amount: subscription.next_billing_amount,
        currency: 'KWD',
        paymentMethodId: createDto.paymentMethodId,
        customerId: user.id,
        metadata: {
          subscriptionId: subscription._id.toString(),
          subscriptionType: 'new_subscription',
        },
        userDefinedField: `SUB_${subscription._id}`,
      });

      checkoutUrl = paymentResult.redirectUrl;

      // Update subscription with payment details
      await this.subscriptionsService.updateSubscriptionStatus(
        subscription._id.toString(),
        SubscriptionStatus.PAST_DUE,
        'Awaiting payment completion',
        user.id
      );
    }

    return {
      success: true,
      message: subscription.status === SubscriptionStatus.TRIALING 
        ? 'Trial subscription created successfully' 
        : 'Subscription created, please complete payment',
      data: {
        subscriptionId: subscription._id.toString(),
        status: subscription.status,
        trialEndsAt: subscription.trial_ends_at,
        checkoutUrl,
      },
    };
  } catch (error) {
    this.logger.error('Subscription checkout failed:', error);
    throw error;
  }
}
```

### **Feature Access Control Example**

#### **Feature Guard Implementation**
```typescript
// Custom guard for feature access control
@Injectable()
export class FeatureGuard implements CanActivate {
  constructor(
    private readonly subscriptionsService: SubscriptionsService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredFeature = this.reflector.get<string>('feature', context.getHandler());
    if (!requiredFeature) {
      return true; // No feature requirement
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user || user.role !== 'VENDOR') {
      return false;
    }

    try {
      const hasAccess = await this.subscriptionsService.checkFeatureAccess(
        user.id,
        requiredFeature
      );

      if (!hasAccess) {
        throw new ForbiddenException(
          `This feature requires a subscription plan that includes ${requiredFeature}`
        );
      }

      return true;
    } catch (error) {
      throw new ForbiddenException('Unable to verify feature access');
    }
  }
}

// Feature decorator
export const RequireFeature = (feature: string) => SetMetadata('feature', feature);

// Usage in controller
@Get('advanced-analytics')
@UseGuards(JwtAuthGuard, VendorGuard, FeatureGuard)
@RequireFeature('advanced_analytics')
@ApiOperation({ summary: 'Get advanced analytics (Premium+ only)' })
async getAdvancedAnalytics(@GetUser() user: any) {
  return this.analyticsService.getAdvancedAnalytics(user.id);
}
```

### **Webhook Processing Example**

#### **Complete Webhook Handler**
```typescript
// Complete webhook processing with security and idempotency
@Post('myfatoorah/payment-status')
@ApiOperation({ summary: 'MyFatoorah payment status webhook' })
async handlePaymentStatusWebhook(
  @Body() webhookData: any,
  @Headers('myfatoorah-signature') signature: string,
  @Req() request: Request,
): Promise<{ success: boolean; message: string }> {
  try {
    // Verify webhook signature
    const isValidSignature = this.myFatoorahService.verifyWebhookSignature(
      JSON.stringify(webhookData),
      signature
    );

    if (!isValidSignature) {
      this.logger.warn('Invalid webhook signature received', {
        signature,
        ip: request.ip,
      });
      throw new UnauthorizedException('Invalid webhook signature');
    }

    // Extract event key for idempotency
    const eventKey = `payment_status_${webhookData.Data?.InvoiceId}_${webhookData.EventType}`;

    // Process webhook with idempotency
    const result = await this.idempotentWebhookService.processWebhook(
      eventKey,
      webhookData,
      async (data) => {
        return this.processPaymentStatusUpdate(data);
      }
    );

    if (result.alreadyProcessed) {
      this.logger.log(`Webhook already processed: ${eventKey}`);
      return { success: true, message: 'Webhook already processed' };
    }

    this.logger.log(`Webhook processed successfully: ${eventKey}`, {
      invoiceId: webhookData.Data?.InvoiceId,
      paymentStatus: webhookData.Data?.InvoiceStatus,
    });

    return { success: true, message: 'Webhook processed successfully' };
  } catch (error) {
    this.logger.error('Webhook processing failed:', error);
    
    // Return success to prevent MyFatoorah retries for client errors
    if (error instanceof UnauthorizedException || error instanceof BadRequestException) {
      return { success: false, message: error.message };
    }
    
    throw error; // Let server errors trigger retries
  }
}

private async processPaymentStatusUpdate(webhookData: any): Promise<any> {
  const { Data: paymentData } = webhookData;
  const invoiceId = paymentData.InvoiceId;
  const paymentStatus = paymentData.InvoiceStatus;

  // Find subscription by pending payment invoice ID
  const subscription = await this.subscriptionModel
    .findOne({ pending_payment_invoice_id: invoiceId })
    .populate('plan_id')
    .exec();

  if (!subscription) {
    this.logger.warn(`No subscription found for invoice: ${invoiceId}`);
    return { processed: false, reason: 'Subscription not found' };
  }

  // Verify payment status with MyFatoorah API (never trust webhook data alone)
  const verificationResult = await this.paymentVerificationService.verifyPaymentStatus(invoiceId);

  if (verificationResult.isSuccessful) {
    await this.paymentVerificationService.updateSubscriptionOnPaymentSuccess(
      subscription,
      verificationResult.paymentData
    );
    
    return { processed: true, action: 'payment_success', subscriptionId: subscription._id };
  } else {
    await this.paymentVerificationService.updateSubscriptionOnPaymentFailure(
      subscription,
      verificationResult.error
    );
    
    return { processed: true, action: 'payment_failed', subscriptionId: subscription._id };
  }
}
```

### **Billing Job Implementation Example**

#### **Complete Cron Job Service**
```typescript
// Complete billing job with comprehensive error handling
@Injectable()
export class BillingJobsService {
  private readonly logger = new Logger(BillingJobsService.name);

  constructor(
    private readonly billingProcessorService: BillingProcessorService,
    private readonly notificationService: NotificationService,
  ) {}

  @Cron('0 3 * * *', {
    name: 'daily-billing-processor',
    timeZone: 'UTC',
  })
  async processDailyBilling() {
    const startTime = Date.now();
    this.logger.log('Starting daily billing processor');

    try {
      const result = await this.billingProcessorService.processDailyBilling();

      const duration = Date.now() - startTime;
      const successRate = result.processedSubscriptions > 0 
        ? (result.successfulBillings / result.processedSubscriptions) * 100 
        : 100;

      this.logger.log(`Daily billing completed in ${duration}ms`, {
        processedSubscriptions: result.processedSubscriptions,
        successfulBillings: result.successfulBillings,
        failedBillings: result.failedBillings,
        successRate: `${successRate.toFixed(2)}%`,
        errors: result.errors.length,
      });

      // Send alert if success rate is low
      if (successRate < 90 && result.processedSubscriptions > 0) {
        await this.sendBillingAlert({
          type: 'low_success_rate',
          successRate,
          totalProcessed: result.processedSubscriptions,
          errors: result.errors,
        });
      }

      // Log individual errors
      for (const error of result.errors) {
        this.logger.error(`Billing error for subscription ${error.subscriptionId}: ${error.error}`);
      }

    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error(`Daily billing processor failed after ${duration}ms:`, error);

      // Send critical alert
      await this.sendBillingAlert({
        type: 'critical_failure',
        error: error.message,
        duration,
      });

      throw error;
    }
  }

  @Cron('0 2 * * *', {
    name: 'trial-expiration-processor',
    timeZone: 'UTC',
  })
  async processTrialExpirations() {
    const startTime = Date.now();
    this.logger.log('Starting trial expiration processor');

    try {
      const result = await this.billingProcessorService.processTrialExpirations();

      const duration = Date.now() - startTime;
      this.logger.log(`Trial expiration processing completed in ${duration}ms`, {
        processedTrials: result.processedTrials,
        convertedToPaid: result.convertedToPaid,
        expired: result.expired,
        errors: result.errors.length,
      });

      // Log individual errors
      for (const error of result.errors) {
        this.logger.error(`Trial expiration error for subscription ${error.subscriptionId}: ${error.error}`);
      }

    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error(`Trial expiration processor failed after ${duration}ms:`, error);
      throw error;
    }
  }

  private async sendBillingAlert(alertData: any): Promise<void> {
    try {
      // Send alert to admin team
      await this.notificationService.sendAdminAlert({
        type: 'billing_alert',
        severity: alertData.type === 'critical_failure' ? 'critical' : 'warning',
        message: `Billing processor alert: ${alertData.type}`,
        data: alertData,
        timestamp: new Date(),
      });
    } catch (error) {
      this.logger.error('Failed to send billing alert:', error);
    }
  }
}
```

---

## 📋 **API Reference Summary**

### **Quick Reference Table**

| Endpoint | Method | Purpose | Auth | Rate Limit |
|----------|--------|---------|------|------------|
| `/api/vendor/subscriptions/plans` | GET | Get available plans | JWT | 100/min |
| `/api/vendor/subscriptions/checkout` | POST | Create subscription | JWT + Vendor | 10/min |
| `/api/vendor/subscriptions` | GET | Get current subscription | JWT + Vendor | 100/min |
| `/api/vendor/subscriptions/upgrade` | PUT | Upgrade plan | JWT + Vendor | 5/min |
| `/api/vendor/subscriptions/cancel` | POST | Cancel subscription | JWT + Vendor | 5/min |
| `/api/vendor/subscription/features` | GET | Get plan features | JWT + Vendor | 100/min |
| `/api/vendor/payment-methods` | GET/POST | Manage payment methods | JWT + Vendor | 50/min |
| `/api/vendor/tokenized-payments/create-token` | POST | Create payment token | JWT + Vendor | 10/min |
| `/api/admin/subscriptions` | GET | List all subscriptions | JWT + Admin | 100/min |
| `/api/admin/payment-management/analytics` | GET | Get analytics | JWT + Admin | 50/min |
| `/api/webhooks/subscriptions/myfatoorah/payment-status` | POST | Payment webhook | Signature | 1000/min |

### **Response Format**
All API responses follow this standard format:
```typescript
interface ApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
  error?: string;
  timestamp?: string;
}
```

### **Error Codes**
| Code | Description | Action |
|------|-------------|--------|
| 400 | Bad Request | Check request parameters |
| 401 | Unauthorized | Check authentication token |
| 403 | Forbidden | Check user permissions |
| 404 | Not Found | Check resource existence |
| 409 | Conflict | Check for duplicate operations |
| 429 | Rate Limited | Reduce request frequency |
| 500 | Server Error | Contact support |

---

## 🎯 **Best Practices**

### **Development Best Practices**

#### **1. Error Handling**
```typescript
// Always use try-catch blocks for async operations
async createSubscription(vendorId: string, createDto: CreateSubscriptionDto): Promise<VendorSubscriptionDocument> {
  try {
    // Validate input
    if (!vendorId || !createDto.planId) {
      throw new BadRequestException('Missing required parameters');
    }

    // Business logic
    const subscription = await this.performSubscriptionCreation(vendorId, createDto);
    
    // Log success
    this.logger.log(`Subscription created successfully`, { 
      subscriptionId: subscription._id, 
      vendorId 
    });
    
    return subscription;
  } catch (error) {
    // Log error with context
    this.logger.error('Subscription creation failed', {
      error: error.message,
      vendorId,
      planId: createDto.planId,
      stack: error.stack,
    });
    
    // Re-throw with appropriate error type
    if (error instanceof BadRequestException) {
      throw error;
    }
    
    throw new InternalServerErrorException('Failed to create subscription');
  }
}
```

#### **2. Input Validation**
```typescript
// Use DTOs with comprehensive validation
export class CreateSubscriptionDto {
  @IsNotEmpty()
  @IsMongoId()
  @ApiProperty({ description: 'Subscription plan ID' })
  planId: string;

  @IsEnum(BillingCycle)
  @ApiProperty({ enum: BillingCycle, description: 'Billing cycle' })
  billingCycle: BillingCycle;

  @IsOptional()
  @IsEnum(['current', 'myfatoorah_recurring'])
  @ApiProperty({ enum: ['current', 'myfatoorah_recurring'], required: false })
  billingStrategy?: string = 'current';

  @IsBoolean()
  @ApiProperty({ description: 'Auto-renew subscription' })
  autoRenew: boolean;

  @IsOptional()
  @IsPositive()
  @ApiProperty({ description: 'Payment method ID', required: false })
  paymentMethodId?: number;

  @ValidateNested()
  @Type(() => CustomerInfoDto)
  @ApiProperty({ type: CustomerInfoDto })
  customerInfo: CustomerInfoDto;
}
```

#### **3. Logging Standards**
```typescript
// Use structured logging with context
this.logger.log('Processing subscription renewal', {
  subscriptionId,
  vendorId,
  planId,
  billingCycle,
  amount,
  timestamp: new Date().toISOString(),
});

this.logger.warn('Payment verification failed, will retry', {
  subscriptionId,
  invoiceId,
  attempt: retryCount,
  nextRetry: nextRetryTime,
});

this.logger.error('Critical billing error', {
  error: error.message,
  stack: error.stack,
  subscriptionId,
  context: 'billing-processor',
  severity: 'critical',
});
```

#### **4. Database Operations**
```typescript
// Use transactions for multi-document operations
async updateSubscriptionWithInvoice(subscriptionId: string, invoiceData: any): Promise<void> {
  const session = await this.connection.startSession();
  
  try {
    await session.withTransaction(async () => {
      // Update subscription
      await this.subscriptionModel.findByIdAndUpdate(
        subscriptionId,
        { $set: { status: SubscriptionStatus.ACTIVE } },
        { session }
      );
      
      // Create invoice
      await this.invoiceModel.create([invoiceData], { session });
      
      // Log audit trail
      await this.auditLogModel.create([{
        subscription_id: subscriptionId,
        action: 'subscription_renewed',
        description: 'Subscription renewed with payment',
        source: 'system',
      }], { session });
    });
  } finally {
    await session.endSession();
  }
}
```

### **Security Best Practices**

#### **1. Webhook Security**
```typescript
// Always verify webhook signatures
private verifyWebhookSignature(payload: string, signature: string): boolean {
  const expectedSignature = crypto
    .createHmac('sha256', this.webhookSecret)
    .update(payload)
    .digest('hex');
    
  return crypto.timingSafeEqual(
    Buffer.from(signature, 'hex'),
    Buffer.from(expectedSignature, 'hex')
  );
}

// Never trust webhook data alone - always verify with API
async processPaymentWebhook(webhookData: any): Promise<void> {
  // Verify signature first
  if (!this.verifyWebhookSignature(payload, signature)) {
    throw new UnauthorizedException('Invalid signature');
  }
  
  // Always verify payment status with API
  const verificationResult = await this.myFatoorahService.getPaymentStatus(
    webhookData.Data.InvoiceId
  );
  
  // Use API data, not webhook data
  await this.updateSubscriptionFromApiData(verificationResult);
}
```

#### **2. Input Sanitization**
```typescript
// Sanitize all user inputs
@Transform(({ value }) => value?.toString().trim())
@IsString()
@MaxLength(100)
customerName: string;

@Transform(({ value }) => value?.toString().toLowerCase().trim())
@IsEmail()
customerEmail: string;

// Validate enum values
@IsEnum(SubscriptionStatus)
status: SubscriptionStatus;
```

#### **3. Rate Limiting**
```typescript
// Apply rate limiting to sensitive endpoints
@UseGuards(ThrottlerGuard)
@Throttle(5, 60) // 5 requests per minute
@Post('checkout')
async createSubscriptionCheckout() {
  // Implementation
}
```

---

## 🔍 **Monitoring & Maintenance**

### **Key Metrics to Monitor**

#### **Business Metrics**
- Monthly Recurring Revenue (MRR)
- Annual Recurring Revenue (ARR)
- Customer Churn Rate
- Trial Conversion Rate
- Average Revenue Per User (ARPU)
- Payment Success Rate

#### **Technical Metrics**
- API Response Times
- Database Query Performance
- Webhook Processing Success Rate
- Payment Verification Success Rate
- Cron Job Execution Times
- Error Rates by Endpoint

#### **Operational Metrics**
- System Uptime
- Database Connection Pool Usage
- Redis Memory Usage
- Queue Processing Times
- Failed Payment Retry Success Rate

### **Alerting Rules**

#### **Critical Alerts**
```yaml
# Payment success rate below 95%
- alert: LowPaymentSuccessRate
  expr: payment_success_rate < 0.95
  for: 5m
  labels:
    severity: critical
  annotations:
    summary: Payment success rate is below 95%

# Webhook processing failures
- alert: WebhookProcessingFailures
  expr: webhook_failure_rate > 0.1
  for: 2m
  labels:
    severity: critical
  annotations:
    summary: High webhook processing failure rate

# Database connection issues
- alert: DatabaseConnectionFailure
  expr: database_connection_errors > 0
  for: 1m
  labels:
    severity: critical
  annotations:
    summary: Database connection failures detected
```

#### **Warning Alerts**
```yaml
# High API response times
- alert: HighAPIResponseTime
  expr: api_response_time_p95 > 2000
  for: 5m
  labels:
    severity: warning
  annotations:
    summary: API response times are high

# Billing job duration
- alert: LongBillingJobDuration
  expr: billing_job_duration > 300000
  for: 1m
  labels:
    severity: warning
  annotations:
    summary: Billing job taking longer than expected
```

### **Maintenance Tasks**

#### **Daily Tasks**
- [ ] Check billing job execution logs
- [ ] Review payment success rates
- [ ] Monitor webhook processing statistics
- [ ] Check system health endpoints
- [ ] Review error logs for patterns

#### **Weekly Tasks**
- [ ] Analyze subscription metrics trends
- [ ] Review database performance
- [ ] Check for failed payment retries
- [ ] Update monitoring dashboards
- [ ] Review security logs

#### **Monthly Tasks**
- [ ] Database maintenance and optimization
- [ ] Review and update subscription plans
- [ ] Analyze customer churn patterns
- [ ] Update documentation
- [ ] Security audit and updates

---

## 📚 **Additional Resources**

### **Documentation Links**
- [MyFatoorah API Documentation](https://myfatoorah.readme.io/)
- [NestJS Documentation](https://docs.nestjs.com/)
- [MongoDB Documentation](https://docs.mongodb.com/)
- [Redis Documentation](https://redis.io/documentation)

### **Related Files**
- `MYFATOORAH_INTEGRATION_GUIDE.md` - Detailed MyFatoorah integration guide
- `VENDOR_PAYMENT_INTEGRATION.md` - Vendor payment flow documentation
- `PRODUCTION_READINESS_SUMMARY.md` - Production deployment guide
- `test-production-readiness.js` - Production readiness test suite

### **Support Contacts**
- **Technical Issues**: tech-support@buzoku.com
- **Payment Issues**: payments@buzoku.com
- **Emergency**: emergency@buzoku.com

---

## 📄 **Changelog**

### **Version 1.0.0** (December 2024)
- ✅ Initial subscription module implementation
- ✅ Three payment method strategies
- ✅ Complete MyFatoorah integration
- ✅ Comprehensive webhook handling
- ✅ Production-ready monitoring
- ✅ Full test coverage
- ✅ Complete documentation

### **Planned Features**
- [ ] Multi-currency support
- [ ] Advanced proration rules
- [ ] Subscription analytics dashboard
- [ ] Customer self-service portal
- [ ] Advanced reporting features

---

**Document Version**: 1.0.0  
**Last Updated**: December 2024  
**Next Review**: January 2025

---

*This documentation is maintained by the Buzoku development team. For questions or updates, please contact the technical team.*