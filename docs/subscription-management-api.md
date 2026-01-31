# Subscription Management System API Documentation

## Overview

The Subscription Management System provides comprehensive subscription and billing functionality for the Buzoku marketplace platform. It enables vendors to subscribe to different plans, manage their subscriptions, handle payments, and access analytics.

## Base URL

All API endpoints are prefixed with `/api` and require authentication unless otherwise specified.

```
Base URL: https://your-domain.com/api
```

## Authentication

Most endpoints require JWT authentication. Include the bearer token in the Authorization header:

```
Authorization: Bearer <your-jwt-token>
```

## API Endpoints

### Subscription Plans

#### Get All Subscription Plans
```http
GET /subscription-plans
```

**Description:** Retrieve all active subscription plans available for vendors.

**Response:**
```json
{
  "success": true,
  "message": "Subscription plans retrieved successfully",
  "data": [
    {
      "id": "plan_id",
      "name": "Basic Plan",
      "description": "Perfect for small vendors getting started",
      "arabicName": "الخطة الأساسية",
      "arabicDescription": "مثالية للبائعين الصغار الذين يبدؤون",
      "price": 29.99,
      "currency": "KWD",
      "billingCycle": "monthly",
      "trialPeriodDays": 14,
      "features": ["Up to 50 products", "Basic analytics"],
      "arabicFeatures": ["حتى 50 منتج", "تحليلات أساسية"],
      "maxProducts": 50,
      "maxOrders": 100,
      "commissionRate": 5.0,
      "isActive": true
    }
  ]
}
```

#### Get Subscription Plan by ID
```http
GET /subscription-plans/{planId}
```

**Parameters:**
- `planId` (string): The subscription plan ID

### Vendor Subscriptions

#### Create Subscription
```http
POST /vendor/subscriptions
```

**Request Body:**
```json
{
  "planId": "plan_id",
  "paymentMethodId": "payment_method_id"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Subscription created successfully",
  "data": {
    "id": "subscription_id",
    "vendorId": "vendor_id",
    "planId": "plan_id",
    "status": "trial",
    "currentPeriodStart": "2024-01-01T00:00:00Z",
    "currentPeriodEnd": "2024-01-15T00:00:00Z",
    "trialEnd": "2024-01-15T00:00:00Z"
  }
}
```

#### Get Current Subscription
```http
GET /vendor/subscriptions/current
```

**Description:** Get the current active subscription for the authenticated vendor.

#### Update Subscription Plan
```http
PUT /vendor/subscriptions/{subscriptionId}/plan
```

**Request Body:**
```json
{
  "newPlanId": "new_plan_id"
}
```

#### Cancel Subscription
```http
DELETE /vendor/subscriptions/{subscriptionId}
```

**Query Parameters:**
- `immediate` (boolean): Whether to cancel immediately or at period end

### Payment Methods

#### Add Payment Method
```http
POST /vendor/payment-methods
```

**Request Body:**
```json
{
  "type": "card",
  "cardToken": "myfatoorah_card_token",
  "isDefault": true
}
```

#### Get Payment Methods
```http
GET /vendor/payment-methods
```

#### Update Default Payment Method
```http
PUT /vendor/payment-methods/{paymentMethodId}/default
```

#### Delete Payment Method
```http
DELETE /vendor/payment-methods/{paymentMethodId}
```

### Invoices

#### Get Vendor Invoices
```http
GET /vendor/invoices
```

**Query Parameters:**
- `page` (number): Page number (default: 1)
- `limit` (number): Items per page (default: 10)
- `status` (string): Filter by status (pending, paid, failed, refunded)
- `startDate` (string): Filter from date (ISO format)
- `endDate` (string): Filter to date (ISO format)

#### Get Invoice by ID
```http
GET /vendor/invoices/{invoiceId}
```

#### Download Invoice PDF
```http
GET /vendor/invoices/{invoiceId}/pdf
```

### Webhooks

#### MyFatoorah Webhook
```http
POST /subscriptions/webhooks/myfatoorah
```

**Description:** Webhook endpoint for MyFatoorah payment notifications. This endpoint is called by MyFatoorah to notify about payment status changes.

**Headers:**
- `x-myfatoorah-signature`: HMAC signature for webhook verification

### Admin Endpoints

#### Get All Subscriptions (Admin)
```http
GET /admin/subscriptions
```

**Query Parameters:**
- `page` (number): Page number
- `limit` (number): Items per page
- `status` (string): Filter by status
- `planId` (string): Filter by plan ID
- `vendorId` (string): Filter by vendor ID

#### Create Subscription Plan (Admin)
```http
POST /admin/subscription-plans
```

#### Update Subscription Plan (Admin)
```http
PUT /admin/subscription-plans/{planId}
```

#### Get Subscription Analytics (Admin)
```http
GET /admin/analytics/subscriptions
```

**Query Parameters:**
- `startDate` (string): Start date for analytics
- `endDate` (string): End date for analytics
- `granularity` (string): Data granularity (day, week, month)

## Error Responses

All error responses follow this format:

```json
{
  "success": false,
  "message": "Error description",
  "error": {
    "code": "ERROR_CODE",
    "details": "Additional error details"
  }
}
```

### Common Error Codes

- `SUBSCRIPTION_NOT_FOUND`: Subscription does not exist
- `SUBSCRIPTION_ALREADY_EXISTS`: Vendor already has an active subscription
- `INVALID_SUBSCRIPTION_STATUS`: Operation not allowed for current subscription status
- `PAYMENT_METHOD_REQUIRED`: Payment method is required for this operation
- `PAYMENT_PROCESSING_ERROR`: Error processing payment
- `PLAN_CHANGE_ERROR`: Error changing subscription plan
- `SUBSCRIPTION_CANCELLATION_ERROR`: Error cancelling subscription
- `INVOICE_PROCESSING_ERROR`: Error processing invoice
- `REFUND_PROCESSING_ERROR`: Error processing refund
- `WEBHOOK_VERIFICATION_ERROR`: Webhook signature verification failed

## Subscription Status Flow

```
trial → active → past_due → cancelled
  ↓       ↓         ↓
active  cancelled  cancelled
```

### Status Descriptions

- **trial**: Subscription is in trial period
- **active**: Subscription is active and paid
- **past_due**: Payment failed, subscription in grace period
- **cancelled**: Subscription has been cancelled
- **incomplete**: Subscription creation incomplete (payment pending)

## Billing Cycles

- **monthly**: Billed every month
- **quarterly**: Billed every 3 months
- **yearly**: Billed every 12 months

## MyFatoorah Integration

The system integrates with MyFatoorah for payment processing. Key integration points:

### Payment Flow
1. Vendor selects subscription plan
2. System creates payment session with MyFatoorah
3. Vendor completes payment on MyFatoorah
4. MyFatoorah sends webhook notification
5. System processes webhook and updates subscription status

### Webhook Security
All webhooks from MyFatoorah are verified using HMAC-SHA256 signature to ensure authenticity.

## Rate Limiting

- Checkout operations: 5 requests per minute per vendor
- General API: 100 requests per minute per user
- Admin operations: 200 requests per minute per admin

## Pagination

List endpoints support pagination with the following parameters:

- `page`: Page number (starts from 1)
- `limit`: Number of items per page (max 100)

Response includes pagination metadata:

```json
{
  "success": true,
  "message": "Data retrieved successfully",
  "data": [...],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 50,
    "totalPages": 5,
    "hasNext": true,
    "hasPrev": false
  }
}
```

## Background Jobs

The system uses BullMQ for background job processing:

### Job Types
- **billing-processor**: Processes recurring billing
- **payment-retry**: Retries failed payments
- **trial-expiry**: Handles trial expiration notifications
- **analytics-aggregator**: Aggregates subscription metrics

### Job Monitoring
Jobs can be monitored through the admin dashboard or BullMQ dashboard if enabled.