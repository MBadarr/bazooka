# Dashboard Analytics API

## Overview
The Dashboard Analytics API provides comprehensive metrics and recent activity data for the admin dashboard.

## Endpoint
```
GET /api/dashboard-analytics
```

## Response Structure
```json
{
  "success": true,
  "message": "Dashboard analytics retrieved successfully",
  "data": {
    "totalUsers": {
      "value": 12345,
      "change": "+12%",
      "changePeriod": "from last month"
    },
    "activeVendors": {
      "value": 247,
      "change": "+8%",
      "changePeriod": "from last month"
    },
    "totalOrders": {
      "value": 8952,
      "change": "+15%",
      "changePeriod": "from last month"
    },
    "totalRevenue": {
      "value": 125420.50,
      "change": "+22%",
      "changePeriod": "from last month"
    },
    "recentActivities": [
      {
        "description": "New vendor registered",
        "timeAgo": "2 hours ago",
        "type": "vendor_registration"
      },
      {
        "description": "Order #12345 completed",
        "timeAgo": "3 hours ago",
        "type": "order_completion"
      },
      {
        "description": "KYC documents submitted",
        "timeAgo": "5 hours ago",
        "type": "kyc_submission"
      },
      {
        "description": "New user registered",
        "timeAgo": "6 hours ago",
        "type": "user_registration"
      }
    ]
  }
}
```

## Metrics Calculated

### Total Users
- Counts all users with status not equal to 'BLOCKED'
- Compares with previous month for percentage change

### Active Vendors
- Counts users with 'VENDOR' role and status not equal to 'BLOCKED'
- Compares with previous month for percentage change

### Total Orders
- Counts all orders in the system
- Compares with previous month for percentage change

### Total Revenue
- Sums `totals.totalPayableCents` from orders with status 'CONFIRMED' or 'DELIVERED'
- Converts from cents to currency units (divides by 100)
- Compares with previous month for percentage change

### Recent Activities
- Shows last 24 hours activities including:
  - New vendor registrations
  - Completed orders
  - KYC document submissions
  - New user registrations
- Limited to 8 most recent activities

## Environment Variables

### Dashboard Frontend Configuration
```bash
# Application Configuration
VITE_APP_TITLE=Bazoko Dashboard (Dev)
VITE_APP_VERSION=1.0.0-dev

# API Configuration
VITE_API_BASE_URL=http://51.112.164.238/api
VITE_API_TIMEOUT=30000

# Feature Flags
VITE_ENABLE_ANALYTICS=false
VITE_ENABLE_ERROR_REPORTING=false

# Security
VITE_ENABLE_HTTPS=false

# Firebase Configuration
VITE_FIREBASE_API_KEY=AIzaSyB9eUxaeAMdBhyGqNoIgL4HsBxrUkBnCH4
VITE_FIREBASE_AUTH_DOMAIN=http://buissness-13bba.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=buissness-13bba
VITE_FIREBASE_STORAGE_BUCKET=http://buissness-13bba.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=70550639248
VITE_FIREBASE_APP_ID=1:70550639248:web:31cbb3445868e8372efe15
```

## CI/CD Configuration

### GitHub Repository Variables
Set these in your GitHub repository settings under Settings > Secrets and variables > Actions > Variables:

```
VITE_APP_TITLE=Bazoko Dashboard
VITE_APP_VERSION=1.0.0
VITE_API_BASE_URL=https://api.buzoku.com/api
VITE_API_TIMEOUT=30000
VITE_ENABLE_ANALYTICS=true
VITE_ENABLE_ERROR_REPORTING=true
VITE_ENABLE_HTTPS=true
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789
VITE_FIREBASE_APP_ID=1:123456789:web:abcdef123456
```

### GitHub Repository Secrets
Set these in your GitHub repository settings under Settings > Secrets and variables > Actions > Secrets:

```
VITE_FIREBASE_API_KEY=your-firebase-api-key
```

## Deployment

The deployment script automatically updates environment variables during deployment. The CI/CD pipeline:

1. Fetches the latest code
2. Updates environment variables in the `.env` file
3. Installs dependencies (if needed)
4. Restarts the PM2 application

## Usage Example

```typescript
// Frontend usage example
const response = await fetch('/api/dashboard-analytics');
const data = await response.json();

console.log('Total Users:', data.data.totalUsers.value);
console.log('Revenue:', data.data.totalRevenue.value, 'KWD');
console.log('Recent Activities:', data.data.recentActivities);
```

## Error Handling

The API follows the standard error response format:
```json
{
  "success": false,
  "message": "Error message",
  "data": null
}
```

Common error scenarios:
- Database connection issues
- Invalid date ranges
- Missing required data