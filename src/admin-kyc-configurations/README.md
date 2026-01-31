# Admin KYC Configurations

This module manages the configuration of KYC (Know Your Customer) document requirements for vendor verification in the Bazoko platform.

## Overview

The Admin KYC Configurations module allows administrators to:
- Create and manage KYC document types that vendors must provide
- Set which documents are required vs optional
- Enable/disable document types
- Provide both English and Arabic titles and descriptions
- Associate icons and images with document types

## Schema

The `admin_kyc_configurations` collection contains the following fields:

- `id`: Unique identifier (auto-generated)
- `userId`: Reference to the admin user who created the configuration
- `title`: English title of the KYC document type
- `arabicTitle`: Arabic title of the KYC document type
- `description`: English description of the KYC document type
- `arabicDescription`: Arabic description of the KYC document type
- `isRequired`: Boolean indicating if this document is required (default: false)
- `isActive`: Boolean indicating if this configuration is active (default: true)
- `imageUrl`: Array of image URLs for this document type (default: [])
- `createdAt`: Timestamp when the configuration was created
- `updatedAt`: Timestamp when the configuration was last updated

## API Endpoints

All endpoints require admin authentication (`AdminOrSubAdminGuard`).

### Base URL: `/admin-kyc-configurations`

- `POST /` - Create a new KYC configuration
- `GET /` - Get all KYC configurations with pagination (supports `?page=1&perPage=10`)
- `GET /active` - Get only active KYC configurations
- `GET /required` - Get only required and active KYC configurations
- `GET /:id` - Get a specific KYC configuration by ID
- `PATCH /:id` - Update a KYC configuration
- `DELETE /:id` - Delete a KYC configuration
- `PATCH /:id/toggle-active` - Toggle the active status
- `PATCH /:id/toggle-required` - Toggle the required status

## Usage Examples

### Creating a KYC Configuration

```typescript
const createDto = {
  title: "Commercial License",
  arabicTitle: "رخصة تجارية",
  description: "Valid commercial license for food business",
  arabicDescription: "رخصة تجارية صالحة لشركة الطعام",
  isRequired: true,
  isActive: true,
  imageUrl: ["https://example.com/license-example1.jpg", "https://example.com/license-example2.jpg"]
};
```

### Getting Required Documents

```typescript
// Get all documents that are both required and active
const requiredDocs = await adminKycConfigurationsService.findRequired();
```

### Pagination

```typescript
// Get paginated results (default: page=1, perPage=10)
const paginatedResults = await adminKycConfigurationsService.findAllPaginated({
  page: 1,
  perPage: 10
});

// Response structure:
// {
//   records: [...], // Array of KYC configurations
//   pagination: {
//     totalRecords: 25,
//     page: 1,
//     limit: 10,
//     totalPages: 3
//   }
// }
```

### API Usage Examples

```bash
# Get first page with default 10 items per page
GET /admin-kyc-configurations

# Get second page with 5 items per page
GET /admin-kyc-configurations?page=2&perPage=5

# Get third page with 20 items per page
GET /admin-kyc-configurations?page=3&perPage=20
```

## Security

- All endpoints are protected by JWT authentication
- Admin role is required for all operations
- Input validation is enforced through DTOs
- MongoDB ObjectId validation for ID parameters

## Integration

This module integrates with:
- User management system (for admin user references)
- Authentication system (for admin role verification)
- MongoDB (for data persistence)

The configurations created here can be used by the vendor KYC submission system to determine which documents are required for vendor verification.
