# 🚀 Subscription System API Quick Reference

## 🔑 Authentication

All endpoints require JWT token in Authorization header:

```
Authorization: Bearer <your_jwt_token>
```

---

## 👨‍💼 Admin Endpoints

### 📋 Subscription Plans Management

| Method   | Endpoint                               | Description           |
| -------- | -------------------------------------- | --------------------- |
| `GET`    | `/api/admin/subscription-plans`        | List all plans        |
| `POST`   | `/api/admin/subscription-plans`        | Create new plan       |
| `GET`    | `/api/admin/subscription-plans/:id`    | Get plan details      |
| `PATCH`  | `/api/admin/subscription-plans/:id`    | Update plan           |
| `DELETE` | `/api/admin/subscription-plans/:id`    | Delete plan           |
| `GET`    | `/api/admin/subscription-plans/active` | Get active plans only |

### 👥 Vendor Subscriptions Management

| Method | Endpoint                                  | Description              |
| ------ | ----------------------------------------- | ------------------------ |
| `GET`  | `/api/admin/subscriptions`                | List all subscriptions   |
| `GET`  | `/api/admin/subscriptions/:id`            | Get subscription details |
| `POST` | `/api/admin/subscriptions/:id/cancel`     | Cancel subscription      |
| `POST` | `/api/admin/subscriptions/:id/reactivate` | Reactivate subscription  |

### 📊 Analytics & Reporting

| Method | Endpoint                            | Description              |
| ------ | ----------------------------------- | ------------------------ |
| `GET`  | `/api/admin/subscription-analytics` | Get analytics dashboard  |
| `GET`  | `/api/admin/subscription-revenue`   | Get revenue reports      |
| `GET`  | `/api/admin/subscription-metrics`   | Get subscription metrics |

---

## 🏪 Vendor Endpoints

### 🛍️ Plan Discovery

| Method | Endpoint                              | Description          |
| ------ | ------------------------------------- | -------------------- |
| `GET`  | `/api/vendor/subscriptions/plans`     | View available plans |
| `GET`  | `/api/vendor/subscriptions/plans/:id` | Get plan details     |

### 💳 Subscription Management

| Method | Endpoint                               | Description              |
| ------ | -------------------------------------- | ------------------------ |
| `GET`  | `/api/vendor/subscriptions`            | Get current subscription |
| `POST` | `/api/vendor/subscriptions/checkout`   | Create new subscription  |
| `PUT`  | `/api/vendor/subscriptions/upgrade`    | Upgrade plan             |
| `PUT`  | `/api/vendor/subscriptions/downgrade`  | Downgrade plan           |
| `POST` | `/api/vendor/subscriptions/cancel`     | Cancel subscription      |
| `POST` | `/api/vendor/subscriptions/reactivate` | Reactivate subscription  |

### 🔒 Feature Access

| Method | Endpoint                                           | Description               |
| ------ | -------------------------------------------------- | ------------------------- |
| `GET`  | `/api/vendor/subscription/features`                | Get all features & limits |
| `GET`  | `/api/vendor/subscription/features/check/:feature` | Check specific feature    |
| `GET`  | `/api/vendor/subscription/features/product-limit`  | Check product limits      |
| `GET`  | `/api/vendor/subscription/features/available`      | List available features   |

### 🧾 Billing & Invoices

| Method | Endpoint                            | Description          |
| ------ | ----------------------------------- | -------------------- |
| `GET`  | `/api/vendor/invoices`              | Get billing history  |
| `GET`  | `/api/vendor/invoices/:id`          | Get invoice details  |
| `GET`  | `/api/vendor/invoices/:id/download` | Download invoice PDF |

---

## 🔗 Webhook Endpoints

### 💰 Payment Webhooks

| Method | Endpoint                                                     | Description            |
| ------ | ------------------------------------------------------------ | ---------------------- |
| `POST` | `/api/webhooks/subscriptions/myfatoorah/payment-status`      | Payment status updates |
| `POST` | `/api/webhooks/subscriptions/myfatoorah/subscription-status` | Subscription updates   |

---

## 📝 Request Examples

### 🆕 Create Subscription

```bash
POST /api/vendor/subscriptions/checkout
{
  "planId": "basic_plan_id",
  "billingCycle": "monthly",
  "autoRenew": true,
  "paymentMethodId": 1,
  "customerInfo": {
    "name": "Vendor Name",
    "email": "vendor@example.com",
    "mobile": "+96512345678"
  }
}
```

### ⬆️ Upgrade Plan

```bash
PUT /api/vendor/subscriptions/upgrade
{
  "newPlanId": "premium_plan_id",
  "newBillingCycle": "yearly",
  "prorationBehavior": "immediate"
}
```

### 🆕 Create Custom Plan (Admin)

```bash
POST /api/admin/subscription-plans
{
  "name_en": "Custom Plan",
  "name_ar": "خطة مخصصة",
  "description_en": "Custom plan description",
  "description_ar": "وصف الخطة المخصصة",
  "slug": "custom-plan",
  "monthly_price": 49.99,
  "yearly_price": 499.99,
  "currency": "KWD",
  "trial_period_days": 14,
  "features": {
    "max_products": 100,
    "analytics": true,
    "priority_support": false,
    "custom_branding": true,
    "api_access": false,
    "dedicated_manager": false,
    "white_label": false,
    "advanced_reporting": false,
    "marketing_tools": true,
    "inventory_management": true
  },
  "plan_type": "custom"
}
```

---

## 🎯 Feature Names Reference

### ✅ Available Features

- `basic_analytics` - Basic analytics (All plans)
- `standard_support` - Standard support (All plans)
- `mobile_app_access` - Mobile app access (All plans)
- `order_management` - Order management (All plans)
- `customer_notifications` - Customer notifications (All plans)
- `advanced_analytics` - Advanced analytics (Premium, Enterprise)
- `priority_support` - Priority support (Premium, Enterprise)
- `custom_branding` - Custom branding (Premium, Enterprise)
- `marketing_tools` - Marketing tools (Premium, Enterprise)
- `inventory_management` - Inventory management (Premium, Enterprise)
- `api_access` - API access (Enterprise only)
- `white_label` - White label solution (Enterprise only)
- `dedicated_manager` - Dedicated manager (Enterprise only)
- `advanced_reporting` - Advanced reporting (Enterprise only)

---

## 📊 Response Format

### ✅ Success Response

```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": {
    // Response data here
  }
}
```

### ❌ Error Response

```json
{
  "success": false,
  "message": "Error description",
  "error": {
    "code": "ERROR_CODE",
    "details": "Additional error information"
  }
}
```

---

## 🔧 Testing Commands

### 🚀 Quick Start

```bash
# 1. Start server
npm run start:dev

# 2. Seed plans
npm run seed:subscription-plans

# 3. Test health
curl http://localhost:3000/health

# 4. View API docs
open http://localhost:3000/api/docs
```

### 🔑 Get Auth Tokens

```bash
# Admin login
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@example.com", "password": "password"}'

# Vendor login
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "vendor@example.com", "password": "password"}'
```

### 📋 Quick Tests

```bash
# Set tokens
export ADMIN_TOKEN="your_admin_jwt"
export VENDOR_TOKEN="your_vendor_jwt"

# List plans (Admin)
curl -H "Authorization: Bearer $ADMIN_TOKEN" \
  http://localhost:3000/api/admin/subscription-plans

# View available plans (Vendor)
curl -H "Authorization: Bearer $VENDOR_TOKEN" \
  http://localhost:3000/api/vendor/subscriptions/plans

# Check features (Vendor)
curl -H "Authorization: Bearer $VENDOR_TOKEN" \
  http://localhost:3000/api/vendor/subscription/features
```

---

## 🎯 Plan Comparison

| Feature                  | Basic      | Premium    | Enterprise  |
| ------------------------ | ---------- | ---------- | ----------- |
| **Products**             | 50         | Unlimited  | Unlimited   |
| **Basic Analytics**      | ✅         | ✅         | ✅          |
| **Advanced Analytics**   | ❌         | ✅         | ✅          |
| **Standard Support**     | ✅         | ✅         | ✅          |
| **Priority Support**     | ❌         | ✅         | ✅          |
| **Custom Branding**      | ❌         | ✅         | ✅          |
| **Marketing Tools**      | ❌         | ✅         | ✅          |
| **Inventory Management** | ❌         | ✅         | ✅          |
| **API Access**           | ❌         | ❌         | ✅          |
| **White Label**          | ❌         | ❌         | ✅          |
| **Dedicated Manager**    | ❌         | ❌         | ✅          |
| **Advanced Reporting**   | ❌         | ❌         | ✅          |
| **Price (Monthly)**      | 29.99 KWD  | 79.99 KWD  | 199.99 KWD  |
| **Price (Yearly)**       | 299.99 KWD | 799.99 KWD | 1999.99 KWD |

---

**🚀 Ready to test! Use this guide alongside the detailed testing guide for complete coverage.**
