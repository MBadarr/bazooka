# KYC Documents Module

This module manages the new KYC verification flow where vendors upload documents based on admin-configured requirements.

## Overview

The KYC Documents module handles:
- Vendor document uploads for KYC verification
- Document status management (pending, approved, rejected, under_review)
- Integration with admin KYC configurations
- Automatic KYC and vendor status updates

## Schema Changes

### Updated KYC Schema
- **Removed**: `vendorId` field (no longer needed)
- **Kept**: All other fields remain the same

### New KYC Documents Schema
- `id`: Auto-generated unique identifier
- `userId`: Reference to the vendor user who uploaded documents - **automatically set from auth token**
- `admin_kyc_id`: Reference to admin KYC configuration
- `kyc_id`: Reference to the main KYC entry - **automatically generated**
- `documents_urls`: Array of document URLs
- `status`: Document status (pending, approved, rejected, under_review) - **defaults to under_review during submission**
- `vendor_comments`: Optional comments from vendor
- `admin_comments`: Optional comments from admin - **can be set during submission**

## API Endpoints

### Base URL: `/kyc-documents`

#### Vendor Endpoints
- `POST /submit` - Submit KYC documents (Next Step endpoint) - **userId from auth token**
- `POST /` - Create a single KYC document - **userId from auth token**
- `PATCH /:id` - Update KYC document - **userId from auth token**
- `GET /user` - Get KYC documents for authenticated user - **userId from auth token**

#### Admin Endpoints
- `GET /` - List all KYC documents
- `GET /kyc/:kycId` - Get KYC documents by KYC ID
- `PATCH /:id/approve` - Approve/reject KYC document
- `DELETE /:id` - Delete KYC document

## Flow Description

1. **Admin Configuration**: Admins create KYC configurations defining required documents
2. **Vendor Upload**: Vendors upload documents using the `/submit` endpoint
3. **Auto KYC Creation**: System automatically creates a KYC entry with user's name and links documents
4. **Status Management**: Admins can approve/reject individual documents
5. **Overall Status**: System automatically updates overall KYC and vendor status

## Usage Examples

### Submit KYC Documents (Next Step)
```typescript
POST /kyc-documents/submit
Authorization: Bearer <jwt_token>
{
  "documents": [
    {
      "admin_kyc_id": "60f6c3f4e1a3b2c4d5e6f789",
      "documents_urls": ["https://example.com/doc1.pdf", "https://example.com/doc2.jpg"],
      "vendor_comments": "Please review these documents",
      "status": "under_review",
      "admin_comments": "Documents look good"
    }
  ]
}
```

### Approve Document
```typescript
PATCH /kyc-documents/:id/approve
{
  "status": "approved",
  "admin_comments": "Documents look good"
}
```

## Status Flow
- **Pending**: Initial status when documents are uploaded
- **Under Review**: Admin is reviewing the documents
- **Approved**: Documents are accepted
- **Rejected**: Documents are rejected (vendor can resubmit)

## Integration
- Automatically updates vendor status based on KYC status
- Cascades to product status when vendor becomes inactive
- Integrates with existing admin KYC configurations
