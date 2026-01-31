# SystemNotification Index Documentation

## Overview

This document provides comprehensive information about the database indexes created for the `system_notifications` collection. These indexes are designed to optimize query performance for the notification management system.

## Index Strategy

The indexing strategy is based on the following query patterns:

1. **Primary Access Pattern**: Retrieve notifications for a specific recipient type and ID
2. **Filtering Pattern**: Filter notifications by read status and notification type
3. **Sorting Pattern**: Order notifications by creation date (newest first)
4. **Reference Pattern**: Query notifications by related entity IDs
5. **Analytics Pattern**: Query notifications by priority and read timestamps

## Index Definitions

### Compound Indexes

#### 1. Primary Query Index
```javascript
{ recipientType: 1, recipientId: 1, createdAt: -1 }
```
- **Name**: `recipient_created_idx`
- **Purpose**: Primary access pattern for retrieving user notifications
- **Query Pattern**: `GET /api/notifications?recipient_type=client&recipient_id=123`
- **Performance**: Supports efficient pagination and sorting
- **Cardinality**: High (unique per recipient + timestamp)

#### 2. Read Status Index
```javascript
{ recipientType: 1, recipientId: 1, isRead: 1 }
```
- **Name**: `recipient_read_status_idx`
- **Purpose**: Filter notifications by read/unread status
- **Query Pattern**: Unread count queries, filtered notification lists
- **Performance**: Optimizes `isRead: false` filters
- **Cardinality**: Medium (3 recipient types × users × 2 read states)

#### 3. Notification Type Index
```javascript
{ notificationType: 1, createdAt: -1 }
```
- **Name**: `notification_type_created_idx`
- **Purpose**: Query notifications by type for analytics and admin views
- **Query Pattern**: Admin dashboard, notification type reports
- **Performance**: Supports type-based filtering with date sorting
- **Cardinality**: Medium (15+ notification types × timestamps)

#### 4. Priority Index
```javascript
{ priority: 1, createdAt: -1 }
```
- **Name**: `priority_created_idx`
- **Purpose**: Query high-priority notifications first
- **Query Pattern**: Priority-based notification delivery
- **Performance**: Optimizes urgent notification queries
- **Cardinality**: Low (4 priority levels × timestamps)

### Single Field Indexes

#### 5. Recipient Type Index
```javascript
{ recipientType: 1 }
```
- **Name**: `recipient_type_idx`
- **Purpose**: Filter by recipient type (admin, vendor, client)
- **Query Pattern**: Admin queries for all notifications by type
- **Cardinality**: Very Low (3 values)

#### 6. Recipient ID Index
```javascript
{ recipientId: 1 }
```
- **Name**: `recipient_id_idx`
- **Purpose**: Find all notifications for a specific user across types
- **Query Pattern**: User profile notification history
- **Cardinality**: High (one per user)

#### 7. Notification Type Index
```javascript
{ notificationType: 1 }
```
- **Name**: `notification_type_idx`
- **Purpose**: Filter by specific notification types
- **Query Pattern**: Analytics, type-specific queries
- **Cardinality**: Low (15+ notification types)

#### 8. Read Status Index
```javascript
{ isRead: 1 }
```
- **Name**: `is_read_idx`
- **Purpose**: Global read/unread statistics
- **Query Pattern**: Platform-wide unread counts
- **Cardinality**: Very Low (2 values)

### Sparse Indexes

#### 9. Related Order Index
```javascript
{ relatedOrderId: 1 }
```
- **Name**: `related_order_idx`
- **Purpose**: Find notifications related to specific orders
- **Query Pattern**: Order detail pages, order-related notifications
- **Sparse**: Only indexes documents with non-null `relatedOrderId`
- **Cardinality**: Medium (one per order with notifications)

#### 10. Related Product Index
```javascript
{ relatedProductId: 1 }
```
- **Name**: `related_product_idx`
- **Purpose**: Find notifications related to specific products
- **Query Pattern**: Product management, vendor notifications
- **Sparse**: Only indexes documents with non-null `relatedProductId`
- **Cardinality**: Medium (one per product with notifications)

#### 11. Related KYC Index
```javascript
{ relatedKycId: 1 }
```
- **Name**: `related_kyc_idx`
- **Purpose**: Find notifications related to KYC documents
- **Query Pattern**: KYC management, vendor verification
- **Sparse**: Only indexes documents with non-null `relatedKycId`
- **Cardinality**: Low (one per KYC document)

#### 12. Related User Index
```javascript
{ relatedUserId: 1 }
```
- **Name**: `related_user_idx`
- **Purpose**: Find notifications about specific users
- **Query Pattern**: User management, admin notifications
- **Sparse**: Only indexes documents with non-null `relatedUserId`
- **Cardinality**: Medium (subset of users with related notifications)

#### 13. Read Timestamp Index
```javascript
{ readAt: 1 }
```
- **Name**: `read_at_idx`
- **Purpose**: Analytics on notification read patterns
- **Query Pattern**: Read time analytics, engagement metrics
- **Sparse**: Only indexes documents with non-null `readAt`
- **Cardinality**: High (unique timestamps for read notifications)

## Query Performance Guidelines

### Optimal Query Patterns

#### ✅ Efficient Queries
```javascript
// 1. Get user notifications (uses recipient_created_idx)
db.system_notifications.find({
  recipientType: "client",
  recipientId: ObjectId("..."),
}).sort({ createdAt: -1 }).limit(20);

// 2. Get unread count (uses recipient_read_status_idx)
db.system_notifications.countDocuments({
  recipientType: "client", 
  recipientId: ObjectId("..."),
  isRead: false
});

// 3. Get notifications by type (uses notification_type_created_idx)
db.system_notifications.find({
  notificationType: "new_order_created"
}).sort({ createdAt: -1 });

// 4. Get order-related notifications (uses related_order_idx)
db.system_notifications.find({
  relatedOrderId: ObjectId("...")
});
```

#### ❌ Inefficient Queries
```javascript
// 1. Missing recipientType in compound query
db.system_notifications.find({
  recipientId: ObjectId("...") // Will not use compound index efficiently
});

// 2. Sorting without proper index
db.system_notifications.find({
  recipientType: "client"
}).sort({ priority: -1 }); // Should include createdAt for optimal performance

// 3. Text search without text index
db.system_notifications.find({
  message: /keyword/i // Consider full-text search if needed
});
```

### Index Usage Monitoring

#### Check Index Usage
```javascript
// Get index usage statistics
db.system_notifications.aggregate([
  { $indexStats: {} }
]);

// Explain query execution
db.system_notifications.find({
  recipientType: "client",
  recipientId: ObjectId("...")
}).explain("executionStats");
```

#### Performance Metrics
- **Execution Time**: < 10ms for indexed queries
- **Documents Examined**: Should equal documents returned for optimal queries
- **Index Hit Ratio**: > 95% for production workloads

## Maintenance Procedures

### Index Health Monitoring

#### Daily Checks
```bash
# Check index sizes
db.system_notifications.stats().indexSizes

# Monitor slow queries (> 100ms)
db.setProfilingLevel(2, { slowms: 100 })
db.system.profile.find().sort({ ts: -1 }).limit(5)
```

#### Weekly Analysis
```javascript
// Analyze index usage patterns
db.system_notifications.aggregate([
  { $indexStats: {} },
  { $sort: { "accesses.ops": -1 } }
]);

// Check for unused indexes
db.system_notifications.aggregate([
  { $indexStats: {} },
  { $match: { "accesses.ops": 0 } }
]);
```

### Index Rebuilding

#### When to Rebuild
- Index fragmentation > 30%
- Significant data growth (> 2x)
- Performance degradation observed
- After major data migrations

#### Rebuild Process
```javascript
// Rebuild specific index
db.system_notifications.reIndex("recipient_created_idx");

// Rebuild all indexes (use with caution in production)
db.system_notifications.reIndex();
```

### Backup and Recovery

#### Index Backup
```bash
# Backup with indexes
mongodump --db buzuko_db --collection system_notifications

# Restore with indexes
mongorestore --db buzuko_db --collection system_notifications
```

#### Index Recreation
```bash
# Run migration script to recreate indexes
npm run migrate:notifications

# Or use the TypeScript migration service
npx ts-node scripts/migrate-system-notifications.ts
```

## Troubleshooting

### Common Issues

#### 1. Slow Query Performance
**Symptoms**: Queries taking > 100ms
**Diagnosis**: 
```javascript
db.system_notifications.find({...}).explain("executionStats")
```
**Solutions**:
- Verify correct index is being used
- Check for missing compound index fields
- Consider adding covering indexes

#### 2. Index Size Growth
**Symptoms**: Indexes consuming excessive disk space
**Diagnosis**:
```javascript
db.system_notifications.stats().indexSizes
```
**Solutions**:
- Archive old notifications
- Implement TTL indexes for automatic cleanup
- Optimize index key selection

#### 3. Write Performance Impact
**Symptoms**: Slow insert/update operations
**Diagnosis**: Monitor index maintenance overhead
**Solutions**:
- Review index necessity
- Use background index builds
- Batch write operations

### Performance Optimization

#### Query Optimization Tips
1. **Use Compound Index Prefixes**: Ensure queries match index key order
2. **Limit Result Sets**: Always use `.limit()` for pagination
3. **Project Required Fields**: Use `.select()` to reduce data transfer
4. **Avoid Regex**: Use text indexes for search functionality

#### Index Optimization Tips
1. **Monitor Usage**: Remove unused indexes
2. **Compound Order**: Place high-selectivity fields first
3. **Sparse Indexes**: Use for optional fields to save space
4. **Background Builds**: Create indexes with `background: true`

## Migration Scripts

### Available Scripts

1. **MongoDB Shell Script**: `src/notifications/migrations/create-system-notification-indexes.js`
2. **NestJS Service**: `src/notifications/migrations/system-notification-migration.ts`
3. **Standalone Script**: `scripts/migrate-system-notifications.ts`

### Usage

```bash
# Run standalone migration
npm run migrate:notifications

# Or directly with ts-node
npx ts-node scripts/migrate-system-notifications.ts

# MongoDB shell
mongo buzuko_db < src/notifications/migrations/create-system-notification-indexes.js
```

## Production Deployment Checklist

### Pre-Deployment
- [ ] Review index strategy with DBA team
- [ ] Test migration script in staging environment
- [ ] Verify index creation time estimates
- [ ] Plan maintenance window if needed

### Deployment
- [ ] Run migration script during low-traffic period
- [ ] Monitor index creation progress
- [ ] Verify all indexes created successfully
- [ ] Test query performance post-migration

### Post-Deployment
- [ ] Monitor application performance metrics
- [ ] Check index usage statistics
- [ ] Validate query execution plans
- [ ] Set up ongoing monitoring alerts

## Contact Information

For questions about index strategy or performance issues:
- **Database Team**: [database-team@company.com]
- **Backend Team**: [backend-team@company.com]
- **Documentation**: [Internal Wiki Link]

---

*Last Updated: [Current Date]*
*Version: 1.0*