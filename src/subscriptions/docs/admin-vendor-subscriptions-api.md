# Admin Vendor Subscriptions API

This document provides comprehensive documentation for the Admin Vendor Subscriptions CRUD APIs.

## Overview

The Admin Vendor Subscriptions API allows administrators to manage vendor subscriptions with full CRUD operations. This includes creating, reading, updating, and deleting vendor subscriptions, as well as retrieving statistics and performing bulk operations.

## Base URL

All endpoints are prefixed with `/api/admin/vendor-subscriptions`

## Authentication

All endpoints require:
- JWT Bearer token authentication
- Admin role authorization
- Admin audit logging (all actions are logged)

## Endpoints

### 1. Create Vendor Subscription

**POST** `/api/admin/vendor-subscriptions`

Creates a new subscription for a vendor.

**Request Body:**
```json
{
  "vendor_id": "507f1f77bcf86cd799439011",
  "plan_id": "507f1f77bcf86cd799439012",
  "status": "trialing",
  "start_date": "2024-01-01T00:00:00.000Z",
  "trial_starts_at": "2024-01-01T00:00:00.000Z",
  "trial_ends_at": "2024-01-15T00:00:00.000Z",
  "current_period_start": "2024-01-01T00:00:00.000Z",
  "current_period_end": "2024-02-01T00:00:00.000Z",
  "billing_cycle": "monthly",
  "auto_renew": true,
  "next_billing_amount": 29.99,
  "metadata": {
    "source": "admin_created",
    "notes": "Special case subscription"
  }
}
```

**Response:**
```json
{
  "success": true,
  "message": "Vendor subscription created successfully",
  "data": {
    "id": "507f1f77bcf86cd799439013",
    "vendor_id": "507f1f77bcf86cd799439011",
    "plan_id": "507f1f77bcf86cd799439012",
    "status": "trialing",
    "start_date": "2024-01-01T00:00:00.000Z",
    "trial_starts_at": "2024-01-01T00:00:00.000Z",
    "trial_ends_at": "2024-01-15T00:00:00.000Z",
    "current_period_start": "2024-01-01T00:00:00.000Z",
    "current_period_end": "2024-02-01T00:00:00.000Z",
    "billing_cycle": "monthly",
    "auto_renew": true,
    "cancel_at_period_end": false,
    "billing_strategy": "regular",
    "next_billing_amount": 29.99,
    "failed_payment_count": 0,
    "metadata": {
      "source": "admin_created",
      "notes": "Special case subscription"
    },
    "created_by": "admin_user_id",
    "createdAt": "2024-01-01T00:00:00.000Z",
    "updatedAt": "2024-01-01T00:00:00.000Z"
  }
}
```

### 2. Get All Vendor Subscriptions

**GET** `/api/admin/vendor-subscriptions`

Retrieves all vendor subscriptions with filtering, sorting, and pagination.

**Query Parameters:**
- `vendor_id` (optional): Filter by vendor ID
- `plan_id` (optional): Filter by plan ID
- `status` (optional): Filter by status (trialing, active, past_due, canceled, expired, paused)
- `billing_cycle` (optional): Filter by billing cycle (monthly, yearly)
- `auto_renew` (optional): Filter by auto-renewal setting
- `created_after` (optional): Filter subscriptions created after date
- `created_before` (optional): Filter subscriptions created before date
- `search` (optional): Search by vendor email or name
- `sort_by` (optional): Sort field (default: createdAt)
- `sort_order` (optional): Sort order (asc, desc, default: desc)
- `page` (optional): Page number (default: 1)
- `limit` (optional): Items per page (default: 20, max: 100)
- `include_vendor` (optional): Include vendor details (default: false)
- `include_plan` (optional): Include plan details (default: false)

**Example Request:**
```
GET /api/admin/vendor-subscriptions?status=active&include_vendor=true&page=1&limit=10
```

**Response:**
```json
{
  "success": true,
  "message": "Vendor subscriptions retrieved successfully",
  "data": {
    "subscriptions": [
      {
        "id": "507f1f77bcf86cd799439013",
        "vendor_id": "507f1f77bcf86cd799439011",
        "vendor_details": {
          "id": "507f1f77bcf86cd799439011",
          "email": "vendor@example.com",
          "name": "John Doe",
          "status": "active"
        },
        "plan_id": "507f1f77bcf86cd799439012",
        "status": "active",
        "billing_cycle": "monthly",
        "next_billing_amount": 29.99,
        "createdAt": "2024-01-01T00:00:00.000Z"
      }
    ],
    "total": 150,
    "page": 1,
    "limit": 10,
    "totalPages": 15,
    "hasNextPage": true,
    "hasPrevPage": false
  }
}
```

### 3. Get Subscription Statistics

**GET** `/api/admin/vendor-subscriptions/stats`

Retrieves comprehensive statistics about vendor subscriptions.

**Response:**
```json
{
  "success": true,
  "message": "Subscription statistics retrieved successfully",
  "data": {
    "total_subscriptions": 150,
    "active_subscriptions": 120,
    "trialing_subscriptions": 15,
    "past_due_subscriptions": 5,
    "canceled_subscriptions": 8,
    "expired_subscriptions": 2,
    "paused_subscriptions": 0,
    "total_mrr": 3599.88,
    "average_subscription_value": 29.99,
    "new_subscriptions_this_month": 25,
    "canceled_subscriptions_this_month": 3,
    "churn_rate": 2.5
  }
}
```

### 4. Get Single Vendor Subscription

**GET** `/api/admin/vendor-subscriptions/{id}`

Retrieves a specific vendor subscription by ID.

**Query Parameters:**
- `include_vendor` (optional): Include vendor details
- `include_plan` (optional): Include plan details

**Example Request:**
```
GET /api/admin/vendor-subscriptions/507f1f77bcf86cd799439013?include_vendor=true&include_plan=true
```

### 5. Update Vendor Subscription

**PATCH** `/api/admin/vendor-subscriptions/{id}`

Updates an existing vendor subscription.

**Request Body:**
```json
{
  "status": "active",
  "next_billing_amount": 39.99,
  "auto_renew": false,
  "metadata": {
    "updated_reason": "Plan upgrade"
  }
}
```

### 6. Update Subscription Status

**PATCH** `/api/admin/vendor-subscriptions/{id}/status/{status}`

Updates only the status of a subscription.

**Example:**
```
PATCH /api/admin/vendor-subscriptions/507f1f77bcf86cd799439013/status/active
```

### 7. Cancel Subscription

**PATCH** `/api/admin/vendor-subscriptions/{id}/cancel`

Cancels a vendor subscription.

**Request Body:**
```json
{
  "reason": "Customer requested cancellation",
  "cancel_at_period_end": true
}
```

### 8. Reactivate Subscription

**PATCH** `/api/admin/vendor-subscriptions/{id}/reactivate`

Reactivates a canceled or expired subscription.

### 9. Delete Vendor Subscription

**DELETE** `/api/admin/vendor-subscriptions/{id}`

Permanently deletes a vendor subscription. This action cannot be undone.

### 10. Bulk Update Subscriptions

**POST** `/api/admin/vendor-subscriptions/bulk-update`

Updates multiple subscriptions at once.

**Request Body:**
```json
{
  "subscription_ids": [
    "507f1f77bcf86cd799439013",
    "507f1f77bcf86cd799439014",
    "507f1f77bcf86cd799439015"
  ],
  "updates": {
    "auto_renew": false,
    "metadata": {
      "bulk_updated": true
    }
  }
}
```

**Response:**
```json
{
  "success": true,
  "message": "Bulk update completed successfully",
  "data": {
    "updated_count": 2,
    "errors": [
      {
        "subscription_id": "507f1f77bcf86cd799439015",
        "error": "Vendor subscription not found"
      }
    ]
  }
}
```

## Filter by Specific Criteria

### Get Subscriptions by Vendor

**GET** `/api/admin/vendor-subscriptions/vendor/{vendorId}`

### Get Subscriptions by Plan

**GET** `/api/admin/vendor-subscriptions/plan/{planId}`

### Get Subscriptions by Status

**GET** `/api/admin/vendor-subscriptions/status/{status}`

## Error Responses

All endpoints return standardized error responses:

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

Common HTTP status codes:
- `400` - Bad Request (validation errors, invalid data)
- `401` - Unauthorized (missing or invalid token)
- `403` - Forbidden (insufficient permissions)
- `404` - Not Found (resource not found)
- `409` - Conflict (business rule violation)
- `500` - Internal Server Error

## Audit Logging

All admin actions on vendor subscriptions are automatically logged with:
- Action performed
- Admin user who performed the action
- Timestamp
- Original and new values (for updates)
- Additional context and metadata

## Rate Limiting

Admin endpoints have rate limiting applied:
- 100 requests per minute per admin user
- Bulk operations have additional restrictions

## Best Practices

1. **Always include pagination** when fetching multiple subscriptions
2. **Use filtering** to reduce response size and improve performance
3. **Include vendor/plan details** only when necessary to avoid over-fetching
4. **Use bulk operations** for updating multiple subscriptions
5. **Provide meaningful reasons** when canceling subscriptions
6. **Check statistics regularly** to monitor subscription health
7. **Use proper error handling** for all API calls

## Examples

### Create a trial subscription for a new vendor
```bash
curl -X POST "https://api.buzoku.com/api/admin/vendor-subscriptions" \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "vendor_id": "507f1f77bcf86cd799439011",
    "plan_id": "507f1f77bcf86cd799439012",
    "status": "trialing",
    "start_date": "2024-01-01T00:00:00.000Z",
    "trial_starts_at": "2024-01-01T00:00:00.000Z",
    "trial_ends_at": "2024-01-15T00:00:00.000Z",
    "current_period_start": "2024-01-01T00:00:00.000Z",
    "current_period_end": "2024-02-01T00:00:00.000Z",
    "billing_cycle": "monthly",
    "next_billing_amount": 29.99
  }'
```

### Get all active subscriptions with vendor details
```bash
curl -X GET "https://api.buzoku.com/api/admin/vendor-subscriptions?status=active&include_vendor=true&limit=50" \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN"
```

### Update subscription to cancel at period end
```bash
curl -X PATCH "https://api.buzoku.com/api/admin/vendor-subscriptions/507f1f77bcf86cd799439013" \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "cancel_at_period_end": true,
    "cancellation_reason": "Customer requested cancellation"
  }'
```