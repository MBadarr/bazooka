# Loyalty Points System - Production Ready APIs

This module provides a comprehensive loyalty points system for the Buzoku application, featuring user points management and admin-configurable points products with full CRUD operations.

## 🚀 Production Features

### ✅ Security & Authentication
- JWT authentication on all endpoints
- Role-based access control (Admin/Sub-Admin for management)
- Input validation and sanitization
- SQL injection protection via Mongoose

### ✅ Data Validation & Error Handling
- Comprehensive input validation with class-validator
- Custom error messages and proper HTTP status codes
- MongoDB ObjectId validation
- Conflict detection for duplicate amounts
- Graceful error handling with try-catch blocks

### ✅ API Documentation
- Complete Swagger/OpenAPI documentation
- Request/response schemas defined
- Error response examples
- Parameter descriptions and examples

### ✅ Performance & Scalability
- Pagination support for large datasets
- Database indexing on frequently queried fields
- Efficient MongoDB queries with lean()
- Proper sorting and filtering

### ✅ Testing
- Unit tests for service layer
- Mock implementations for database operations
- Edge case coverage

## 📋 API Endpoints

### Public Endpoints (Authenticated Users)
```
GET /api/loyalty-points-products
- Get available points products for purchase
- Returns only active products
- No sensitive admin information exposed
```

```
GET /api/user-points/:userId
- Get user points balance and transaction history
- Existing endpoint for user points management
```

### Admin Endpoints (Admin/Sub-Admin Only)

#### Product Management
```
POST /api/admin/loyalty-points-products
- Create new loyalty points product
- Validates unique amounts
- Full input validation

GET /api/admin/loyalty-points-products
- List all products with pagination
- Supports filtering by status
- Search in descriptions
- Configurable sorting

GET /api/admin/loyalty-points-products/active
- Get only active products
- Admin view of what users see

GET /api/admin/loyalty-points-products/:id
- Get specific product by ID
- Validates MongoDB ObjectId format

PATCH /api/admin/loyalty-points-products/:id
- Update existing product
- Partial updates supported
- Conflict detection for amount changes

DELETE /api/admin/loyalty-points-products/:id
- Permanently delete product
- Validates existence before deletion

PATCH /api/admin/loyalty-points-products/:id/toggle-status
- Toggle active/inactive status
- Soft enable/disable without deletion
```

## 📊 Query Parameters (Admin List Endpoint)

```typescript
{
  page?: number;           // Page number (default: 1)
  limit?: number;          // Items per page (default: 10, max: 100)
  isActive?: boolean;      // Filter by active status
  search?: string;         // Search in description
  sortBy?: string;         // Sort field (amount, points, sortOrder, etc.)
  sortOrder?: 'asc'|'desc'; // Sort direction (default: asc)
}
```

## 🗄️ Data Models

### LoyaltyPointsProduct Schema
```typescript
{
  id: string;                    // MongoDB ObjectId
  amount: number;                // Currency amount (0.01-10,000 KD)
  points: number;                // Points awarded (1-1,000,000)
  discountPercentage: number;    // Discount % (0-100, default: 0)
  isActive: boolean;             // Availability (default: true)
  description?: string;          // Optional description (max 500 chars)
  sortOrder: number;             // Display order (0-9999, default: 0)
  createdAt: Date;               // Auto-generated
  updatedAt: Date;               // Auto-generated
}
```

### Response Format
```typescript
{
  success: boolean;
  message: string;
  data: LoyaltyPointsProduct[];
  pagination?: {               // Only on paginated endpoints
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}
```

## 🔧 Example Usage

### Create Points Product
```bash
POST /api/admin/loyalty-points-products
Authorization: Bearer <jwt-token>
Content-Type: application/json

{
  "amount": 1,
  "points": 100,
  "discountPercentage": 0,
  "description": "Basic points package - Great value!",
  "sortOrder": 1,
  "isActive": true
}
```

### List Products with Pagination
```bash
GET /api/admin/loyalty-points-products?page=1&limit=10&isActive=true&sortBy=amount&sortOrder=asc
Authorization: Bearer <jwt-token>
```

### User View Available Products
```bash
GET /api/loyalty-points-products
Authorization: Bearer <jwt-token>
```

## 🛡️ Business Rules

1. **Unique Amounts**: Each currency amount can only have one product
2. **Validation Limits**: 
   - Amount: 0.01 - 10,000 KD
   - Points: 1 - 1,000,000
   - Discount: 0 - 100%
   - Description: Max 500 characters
3. **Sorting**: Products sorted by sortOrder, then amount
4. **Status Management**: Soft delete via isActive flag
5. **Public Visibility**: Only active products shown to users

## 🔐 Security Features

- **Input Sanitization**: All string inputs trimmed and validated
- **Type Safety**: Strong TypeScript typing throughout
- **Rate Limiting**: Inherits from application-level rate limiting
- **Authorization**: Role-based access with JWT guards
- **Validation**: Comprehensive validation with detailed error messages

## 📈 Performance Optimizations

- **Database Indexes**: Automatic indexing on amount and isActive fields
- **Lean Queries**: Using .lean() for read operations
- **Pagination**: Prevents large data transfers
- **Efficient Sorting**: Database-level sorting with compound indexes

## 🧪 Testing Coverage

- Unit tests for all service methods
- Error case handling
- Validation testing
- Mock database operations
- Edge case scenarios

This implementation is production-ready with comprehensive error handling, security measures, performance optimizations, and complete API documentation suitable for a commercial application.