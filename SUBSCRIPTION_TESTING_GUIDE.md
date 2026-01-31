# 🚀 Complete End-to-End Subscription System Testing Guide

## 📋 Table of Contents
1. [Initial Setup](#initial-setup)
2. [Admin Flow Testing](#admin-flow-testing)
3. [Vendor Flow Testing](#vendor-flow-testing)
4. [Feature Access Testing](#feature-access-testing)
5. [Payment & Webhook Testing](#payment--webhook-testing)
6. [Analytics & Reporting Testing](#analytics--reporting-testing)
7. [Troubleshooting](#troubleshooting)

---

## 🔧 Initial Setup

### Step 1: Start the Application
```bash
# Start the server
npm run start:dev

# In another terminal, seed the subscription plans
npm run seed:subscription-plans
```

### Step 2: Verify Setup
```bash
# Check if server is running
curl http://localhost:3000/health

# Check API documentation
# Open: http://localhost:3000/api/docs
```

### Step 3: Create Test Users
You'll need both admin and vendor users for testing. If you don't have them, create them via your existing user registration endpoints.

---

## 👨‍💼 Admin Flow Testing

### 🎯 **PHASE 1: Subscription Plans Management**

#### 1.1 Get Admin JWT Token
```bash
# Login as admin (replace with your admin credentials)
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@buzoku.com",
    "password": "your_admin_password"
  }'

# Save the JWT token from response
export ADMIN_TOKEN="your_jwt_token_here"
```

#### 1.2 View All Subscription Plans
```bash
curl -X GET http://localhost:3000/api/admin/subscription-plans \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json"
```

**Expected Response:**
```json
{
  "success": true,
  "message": "Subscription plans retrieved successfully",
  "data": [
    {
      "id": "plan_id_1",
      "name_en": "Basic Plan",
      "name_ar": "الخطة الأساسية",
      "monthly_price": 29.99,
      "yearly_price": 299.99,
      "features": {
        "max_products": 50,
        "analytics": false,
        "priority_support": false,
        "api_access": false
      },
      "plan_type": "basic"
    }
  ]
}
```

#### 1.3 Get Active Plans Only
```bash
curl -X GET http://localhost:3000/api/admin/subscription-plans/active \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

#### 1.4 Create Custom Plan (Optional)
```bash
curl -X POST http://localhost:3000/api/admin/subscription-plans \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name_en": "Custom Plan",
    "name_ar": "خطة مخصصة",
    "description_en": "Custom plan for testing",
    "description_ar": "خطة مخصصة للاختبار",
    "slug": "custom-test-plan",
    "monthly_price": 49.99,
    "yearly_price": 499.99,
    "currency": "KWD",
    "trial_period_days": 7,
    "features": {
      "max_products": 100,
      "analytics": true,
      "priority_support": false,
      "custom_branding": false,
      "api_access": false,
      "dedicated_manager": false,
      "white_label": false,
      "advanced_reporting": false,
      "marketing_tools": false,
      "inventory_management": false
    },
    "plan_type": "custom"
  }'
```

#### 1.5 Update Plan
```bash
# Get plan ID from previous responses
export PLAN_ID="your_plan_id_here"

curl -X PATCH http://localhost:3000/api/admin/subscription-plans/$PLAN_ID \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "monthly_price": 39.99,
    "yearly_price": 399.99
  }'
```

### 🎯 **PHASE 2: Vendor Subscriptions Management**

#### 2.1 View All Vendor Subscriptions
```bash
curl -X GET http://localhost:3000/api/admin/subscriptions \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

#### 2.2 View Specific Subscription
```bash
export SUBSCRIPTION_ID="subscription_id_here"

curl -X GET http://localhost:3000/api/admin/subscriptions/$SUBSCRIPTION_ID \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

#### 2.3 Cancel Vendor Subscription (Admin Action)
```bash
curl -X POST http://localhost:3000/api/admin/subscriptions/$SUBSCRIPTION_ID/cancel \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "reason": "Admin cancellation for testing",
    "cancelationType": "immediate"
  }'
```

### 🎯 **PHASE 3: Analytics & Reporting**

#### 3.1 Get Subscription Analytics
```bash
curl -X GET http://localhost:3000/api/admin/subscription-analytics \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

**Expected Response:**
```json
{
  "success": true,
  "data": {
    "totalSubscriptions": 15,
    "activeSubscriptions": 12,
    "trialingSubscriptions": 2,
    "canceledSubscriptions": 1,
    "monthlyRecurringRevenue": 1200.50,
    "annualRecurringRevenue": 14406.00,
    "churnRate": 5.2,
    "conversionRate": 85.7
  }
}
```

#### 3.2 Get Revenue Reports
```bash
curl -X GET "http://localhost:3000/api/admin/subscription-revenue?startDate=2024-01-01&endDate=2024-12-31" \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

#### 3.3 Get Subscription Metrics
```bash
curl -X GET http://localhost:3000/api/admin/subscription-metrics \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

---

## 🏪 Vendor Flow Testing

### 🎯 **PHASE 1: Plan Discovery & Selection**

#### 1.1 Get Vendor JWT Token
```bash
# Login as vendor (replace with your vendor credentials)
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "vendor@buzoku.com",
    "password": "your_vendor_password"
  }'

# Save the JWT token
export VENDOR_TOKEN="your_vendor_jwt_token_here"
```

#### 1.2 View Available Plans (Vendor Perspective)
```bash
curl -X GET http://localhost:3000/api/vendor/subscriptions/plans \
  -H "Authorization: Bearer $VENDOR_TOKEN"
```

#### 1.3 Get Specific Plan Details
```bash
export BASIC_PLAN_ID="basic_plan_id_from_response"

curl -X GET http://localhost:3000/api/vendor/subscriptions/plans/$BASIC_PLAN_ID \
  -H "Authorization: Bearer $VENDOR_TOKEN"
```

### 🎯 **PHASE 2: Subscription Creation**

#### 2.1 Check Current Subscription Status
```bash
curl -X GET http://localhost:3000/api/vendor/subscriptions \
  -H "Authorization: Bearer $VENDOR_TOKEN"
```

**Expected Response (No Subscription):**
```json
{
  "success": false,
  "message": "No active subscription found",
  "error": {
    "code": "NOT_FOUND"
  }
}
```

#### 2.2 Create New Subscription (Basic Plan)
```bash
curl -X POST http://localhost:3000/api/vendor/subscriptions/checkout \
  -H "Authorization: Bearer $VENDOR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "planId": "'$BASIC_PLAN_ID'",
    "billingCycle": "monthly",
    "autoRenew": true,
    "paymentMethodId": 1,
    "customerInfo": {
      "name": "Test Vendor",
      "email": "vendor@buzoku.com",
      "mobile": "+96512345678"
    }
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "message": "Subscription created successfully",
  "data": {
    "subscription": {
      "id": "sub_123456",
      "vendor_id": "vendor_id",
      "plan_id": "basic_plan_id",
      "status": "trialing",
      "trial_ends_at": "2024-01-15T00:00:00.000Z"
    },
    "checkoutUrl": "https://apitest.myfatoorah.com/v2/SendPayment/...",
    "invoiceId": "INV-123456",
    "paymentId": "pay_123456"
  }
}
```

#### 2.3 Complete Payment (Follow Checkout URL)
1. **Open the `checkoutUrl` in browser**
2. **Complete payment using test card:**
   - Card Number: `4111111111111111`
   - Expiry: `12/25`
   - CVV: `123`
3. **Verify payment completion**

#### 2.4 Verify Subscription After Payment
```bash
curl -X GET http://localhost:3000/api/vendor/subscriptions \
  -H "Authorization: Bearer $VENDOR_TOKEN"
```

**Expected Response (Active Subscription):**
```json
{
  "success": true,
  "data": {
    "id": "sub_123456",
    "status": "active",
    "plan_id": {
      "name_en": "Basic Plan",
      "monthly_price": 29.99,
      "features": {
        "max_products": 50,
        "analytics": false
      }
    },
    "current_period_end": "2024-02-01T00:00:00.000Z",
    "next_billing_date": "2024-02-01T00:00:00.000Z"
  }
}
```

### 🎯 **PHASE 3: Feature Access Testing**

#### 3.1 Check All Available Features
```bash
curl -X GET http://localhost:3000/api/vendor/subscription/features \
  -H "Authorization: Bearer $VENDOR_TOKEN"
```

**Expected Response (Basic Plan):**
```json
{
  "success": true,
  "data": {
    "planName": "Basic Plan",
    "planType": "basic",
    "status": "active",
    "features": {
      "basic_analytics": true,
      "standard_support": true,
      "mobile_app_access": true,
      "order_management": true,
      "customer_notifications": true,
      "advanced_analytics": false,
      "priority_support": false,
      "custom_branding": false,
      "api_access": false,
      "white_label": false,
      "dedicated_manager": false
    },
    "limits": {
      "maxProducts": 50,
      "currentProducts": 0
    },
    "availableFeatures": [
      "basic_analytics",
      "standard_support",
      "mobile_app_access",
      "order_management",
      "customer_notifications"
    ]
  }
}
```

#### 3.2 Check Specific Feature Access
```bash
# Test advanced analytics (should be denied for Basic plan)
curl -X GET http://localhost:3000/api/vendor/subscription/features/check/advanced_analytics \
  -H "Authorization: Bearer $VENDOR_TOKEN"
```

**Expected Response:**
```json
{
  "success": true,
  "data": {
    "hasAccess": false,
    "reason": "Feature 'advanced_analytics' not available in Basic Plan plan",
    "planName": "Basic Plan",
    "planType": "basic"
  }
}
```

#### 3.3 Check Product Limit
```bash
curl -X GET http://localhost:3000/api/vendor/subscription/features/product-limit \
  -H "Authorization: Bearer $VENDOR_TOKEN"
```

**Expected Response:**
```json
{
  "success": true,
  "data": {
    "canAddProduct": true,
    "currentCount": 0,
    "limit": 50
  }
}
```

### 🎯 **PHASE 4: Plan Upgrades**

#### 4.1 Check Upgrade Options
```bash
export PREMIUM_PLAN_ID="premium_plan_id_from_plans_list"

curl -X GET http://localhost:3000/api/vendor/subscription/features/upgrade-options/$PREMIUM_PLAN_ID \
  -H "Authorization: Bearer $VENDOR_TOKEN"
```

#### 4.2 Upgrade to Premium Plan
```bash
curl -X PUT http://localhost:3000/api/vendor/subscriptions/upgrade \
  -H "Authorization: Bearer $VENDOR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "newPlanId": "'$PREMIUM_PLAN_ID'",
    "newBillingCycle": "monthly",
    "prorationBehavior": "immediate"
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "message": "Subscription upgraded successfully",
  "data": {
    "subscription": {
      "id": "sub_123456",
      "plan_id": "premium_plan_id",
      "status": "active"
    },
    "prorationAmount": 50.00,
    "checkoutUrl": "https://apitest.myfatoorah.com/...",
    "effectiveDate": "2024-01-01T12:00:00.000Z"
  }
}
```

#### 4.3 Verify Upgrade Success
```bash
curl -X GET http://localhost:3000/api/vendor/subscription/features \
  -H "Authorization: Bearer $VENDOR_TOKEN"
```

**Expected Response (Premium Plan):**
```json
{
  "success": true,
  "data": {
    "planName": "Premium Plan",
    "planType": "premium",
    "features": {
      "advanced_analytics": true,
      "priority_support": true,
      "custom_branding": true,
      "api_access": false,
      "white_label": false
    },
    "limits": {
      "maxProducts": "unlimited"
    }
  }
}
```

### 🎯 **PHASE 5: Subscription Management**

#### 5.1 View Billing History
```bash
curl -X GET http://localhost:3000/api/vendor/invoices \
  -H "Authorization: Bearer $VENDOR_TOKEN"
```

#### 5.2 Download Invoice
```bash
export INVOICE_ID="invoice_id_from_history"

curl -X GET http://localhost:3000/api/vendor/invoices/$INVOICE_ID/download \
  -H "Authorization: Bearer $VENDOR_TOKEN"
```

#### 5.3 Cancel Subscription
```bash
curl -X POST http://localhost:3000/api/vendor/subscriptions/cancel \
  -H "Authorization: Bearer $VENDOR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "cancelationType": "end_of_period",
    "reason": "Testing cancellation flow",
    "requireConfirmation": false
  }'
```

#### 5.4 Reactivate Subscription
```bash
curl -X POST http://localhost:3000/api/vendor/subscriptions/reactivate \
  -H "Authorization: Bearer $VENDOR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "planId": "'$PREMIUM_PLAN_ID'",
    "billingCycle": "monthly",
    "paymentMethodId": 1
  }'
```

---

## 🔒 Feature Access Testing

### 🎯 **Test Feature Enforcement in Your Controllers**

#### Test 1: Product Creation with Limits (Basic Plan - 50 products max)

**Create products up to limit:**
```bash
# Create products 1-50 (should succeed)
for i in {1..50}; do
  curl -X POST http://localhost:3000/api/products \
    -H "Authorization: Bearer $VENDOR_TOKEN" \
    -H "Content-Type: application/json" \
    -d '{
      "name": "Test Product '$i'",
      "description": "Test product for limit testing",
      "price": 10.99,
      "category": "test"
    }'
done

# Try to create 51st product (should fail)
curl -X POST http://localhost:3000/api/products \
  -H "Authorization: Bearer $VENDOR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Product 51",
    "description": "This should fail",
    "price": 10.99,
    "category": "test"
  }'
```

**Expected Error Response:**
```json
{
  "success": false,
  "message": "Product limit reached (50 products allowed in Basic Plan plan)",
  "error": {
    "code": "FORBIDDEN"
  }
}
```

#### Test 2: Advanced Analytics Access (Basic Plan - Should Deny)

```bash
# Try to access advanced analytics endpoint
curl -X GET http://localhost:3000/api/analytics/advanced \
  -H "Authorization: Bearer $VENDOR_TOKEN"
```

**Expected Error Response:**
```json
{
  "success": false,
  "message": "Access denied to feature: advanced_analytics",
  "error": {
    "code": "FORBIDDEN"
  }
}
```

#### Test 3: API Access (Enterprise Only)

```bash
# Try to access API endpoint (should fail for Basic/Premium)
curl -X POST http://localhost:3000/api/products/api/export \
  -H "Authorization: Bearer $VENDOR_TOKEN"
```

**Expected Error Response:**
```json
{
  "success": false,
  "message": "Access denied to feature: api_access",
  "error": {
    "code": "FORBIDDEN"
  }
}
```

---

## 💳 Payment & Webhook Testing

### 🎯 **Test Payment Webhooks**

#### 1. Test Payment Success Webhook
```bash
curl -X POST http://localhost:3000/api/webhooks/subscriptions/myfatoorah/payment-status \
  -H "Content-Type: application/json" \
  -H "x-myfatoorah-signature: test_signature" \
  -d '{
    "EventType": "PaymentStatusChanged",
    "Data": {
      "InvoiceId": "123456",
      "InvoiceStatus": "Paid",
      "InvoiceValue": 29.99,
      "CustomerReference": "vendor_id_here"
    }
  }'
```

#### 2. Test Payment Failure Webhook
```bash
curl -X POST http://localhost:3000/api/webhooks/subscriptions/myfatoorah/payment-status \
  -H "Content-Type: application/json" \
  -H "x-myfatoorah-signature: test_signature" \
  -d '{
    "EventType": "PaymentStatusChanged",
    "Data": {
      "InvoiceId": "123456",
      "InvoiceStatus": "Failed",
      "InvoiceValue": 29.99,
      "CustomerReference": "vendor_id_here"
    }
  }'
```

---

## 📊 Analytics & Reporting Testing

### 🎯 **Test Analytics Endpoints**

#### 1. Monthly Analytics
```bash
curl -X GET "http://localhost:3000/api/admin/subscription-analytics?period=monthly" \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

#### 2. Revenue by Plan
```bash
curl -X GET "http://localhost:3000/api/admin/subscription-revenue?groupBy=plan" \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

#### 3. Churn Analysis
```bash
curl -X GET "http://localhost:3000/api/admin/subscription-analytics?metric=churn" \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

---

## 🔧 Troubleshooting

### Common Issues & Solutions

#### Issue 1: "No active subscription found"
**Solution:** Ensure vendor has completed the checkout process and payment is successful.

```bash
# Check subscription status
curl -X GET http://localhost:3000/api/vendor/subscriptions \
  -H "Authorization: Bearer $VENDOR_TOKEN"
```

#### Issue 2: "Feature access denied"
**Solution:** Verify the vendor's current plan includes the required feature.

```bash
# Check available features
curl -X GET http://localhost:3000/api/vendor/subscription/features \
  -H "Authorization: Bearer $VENDOR_TOKEN"
```

#### Issue 3: "Product limit exceeded"
**Solution:** Check current product count and plan limits.

```bash
# Check product limits
curl -X GET http://localhost:3000/api/vendor/subscription/features/product-limit \
  -H "Authorization: Bearer $VENDOR_TOKEN"
```

#### Issue 4: Payment webhook not working
**Solution:** Verify webhook secret and signature.

```bash
# Test webhook endpoint
curl -X POST http://localhost:3000/api/webhooks/subscriptions/test \
  -H "Content-Type: application/json" \
  -d '{"test": true}'
```

---

## ✅ Testing Checklist

### Admin Testing Checklist
- [ ] Login as admin
- [ ] View all subscription plans
- [ ] Create custom plan
- [ ] Update plan details
- [ ] View all vendor subscriptions
- [ ] Cancel vendor subscription
- [ ] View analytics dashboard
- [ ] Generate revenue reports
- [ ] Export subscription data

### Vendor Testing Checklist
- [ ] Login as vendor
- [ ] View available plans
- [ ] Create subscription (Basic)
- [ ] Complete payment process
- [ ] Verify subscription status
- [ ] Check feature access
- [ ] Test product limit enforcement
- [ ] Upgrade to Premium plan
- [ ] Verify new features available
- [ ] Test advanced features
- [ ] View billing history
- [ ] Download invoices
- [ ] Cancel subscription
- [ ] Reactivate subscription

### Feature Access Testing Checklist
- [ ] Product creation limits (Basic: 50, Premium/Enterprise: unlimited)
- [ ] Advanced analytics access (Premium/Enterprise only)
- [ ] Priority support access (Premium/Enterprise only)
- [ ] Custom branding access (Premium/Enterprise only)
- [ ] API access (Enterprise only)
- [ ] White label access (Enterprise only)
- [ ] Dedicated manager access (Enterprise only)

### Integration Testing Checklist
- [ ] Payment webhook processing
- [ ] Subscription status updates
- [ ] Automatic billing renewal
- [ ] Trial period expiration
- [ ] Failed payment handling
- [ ] Plan upgrade/downgrade
- [ ] Proration calculations
- [ ] Analytics data accuracy

---

## 🎯 Success Criteria

### ✅ All Tests Pass When:

1. **Admin can manage all subscription plans and vendor subscriptions**
2. **Vendors can subscribe, upgrade, and manage their subscriptions**
3. **Feature access is properly enforced based on subscription plans**
4. **Payment processing works end-to-end with MyFatoorah**
5. **Webhooks properly update subscription statuses**
6. **Analytics provide accurate subscription metrics**
7. **All API endpoints return expected responses**
8. **Error handling provides clear, actionable messages**

---

## 📞 Support

If you encounter any issues during testing:

1. **Check server logs** for detailed error messages
2. **Verify environment variables** are properly set
3. **Ensure database connectivity** and Redis availability
4. **Test with MyFatoorah sandbox** before production
5. **Review API documentation** at `/api/docs`

**Happy Testing! 🚀**