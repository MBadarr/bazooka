# SystemNotification Deployment Guide

## Overview

This guide provides step-by-step instructions for deploying the SystemNotification feature to production while maintaining backward compatibility with existing notification systems.

## Pre-Deployment Checklist

### 1. Environment Preparation

- [ ] **Database Access**: Ensure MongoDB connection with appropriate permissions
- [ ] **Environment Variables**: Verify all required environment variables are set
- [ ] **Backup**: Create full database backup before deployment
- [ ] **Monitoring**: Set up monitoring for new notification endpoints
- [ ] **Rollback Plan**: Prepare rollback procedures and test them

### 2. Code Review and Testing

- [ ] **Code Review**: All SystemNotification code has been reviewed
- [ ] **Unit Tests**: All unit tests pass (if implemented)
- [ ] **Integration Tests**: Cross-module integration tests pass
- [ ] **Performance Tests**: Index performance tests show acceptable results
- [ ] **Compatibility Tests**: Backward compatibility validation passes

### 3. Infrastructure Requirements

- [ ] **Database Indexes**: Migration scripts are ready and tested
- [ ] **API Documentation**: Swagger documentation is updated
- [ ] **Load Testing**: API endpoints can handle expected load
- [ ] **Security Review**: Authentication and authorization are properly implemented

## Deployment Steps

### Phase 1: Database Migration

#### Step 1: Run Index Migration
```bash
# Test the migration in staging first
npm run migrate:notifications

# Verify indexes were created
npm run test:notification-indexes
```

#### Step 2: Validate Database State
```bash
# Run compatibility validation
npm run validate:notification-compatibility
```

**Expected Results:**
- All critical indexes created successfully
- Existing notification preferences remain intact
- App notifications functionality unaffected
- Compatibility score > 90%

### Phase 2: Application Deployment

#### Step 1: Deploy Application Code
```bash
# Build the application
npm run build

# Deploy to production (method depends on your deployment strategy)
# Example for PM2:
pm2 restart buzoku-backend

# Example for Docker:
docker build -t buzoku-backend:latest .
docker-compose up -d
```

#### Step 2: Verify Deployment
```bash
# Check application health
curl -f http://localhost:3000/api/health

# Verify new endpoints are accessible (should return 401 without auth)
curl -f http://localhost:3000/api/notifications?recipient_type=client&recipient_id=507f1f77bcf86cd799439011

# Verify existing endpoints still work
curl -f http://localhost:3000/api/notifications-preferences/507f1f77bcf86cd799439011
```

### Phase 3: Integration Validation

#### Step 1: Test Cross-Module Integration
- [ ] User registration creates admin notifications
- [ ] Order status changes create client notifications
- [ ] KYC uploads create admin notifications
- [ ] Product additions create admin notifications

#### Step 2: Performance Monitoring
- [ ] Monitor API response times
- [ ] Check database query performance
- [ ] Verify index usage in production queries
- [ ] Monitor memory and CPU usage

## Post-Deployment Validation

### 1. Functional Testing

#### Test Notification Creation
```bash
# Test system notification creation (requires authentication)
curl -X POST http://localhost:3000/api/notifications \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -d '{
    "recipientType": "client",
    "recipientId": "507f1f77bcf86cd799439011",
    "notificationType": "test_notification",
    "title": "Test Notification",
    "message": "This is a test notification"
  }'
```

#### Test Notification Retrieval
```bash
# Test getting notifications (requires authentication)
curl -X GET "http://localhost:3000/api/notifications?recipient_type=client&recipient_id=507f1f77bcf86cd799439011" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

#### Test Mark as Read
```bash
# Test marking notifications as read (requires authentication)
curl -X POST http://localhost:3000/api/notifications/mark-read \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -d '{
    "notification_ids": ["NOTIFICATION_ID"],
    "recipient_type": "client",
    "recipient_id": "507f1f77bcf86cd799439011"
  }'
```

### 2. Backward Compatibility Verification

#### Test Existing Notification Preferences
```bash
# Verify notification preferences still work
curl -X GET http://localhost:3000/api/notifications-preferences/507f1f77bcf86cd799439011

# Test updating preferences
curl -X PATCH http://localhost:3000/api/notifications-preferences/507f1f77bcf86cd799439011 \
  -H "Content-Type: application/json" \
  -d '{
    "offersAndPromotions": true,
    "ordersStatus": false
  }'
```

#### Test App Notifications
```bash
# Verify app notifications still work (requires admin auth)
curl -X GET http://localhost:3000/api/app-notifications \
  -H "Authorization: Bearer ADMIN_JWT_TOKEN"
```

### 3. Performance Validation

#### Monitor Key Metrics
- **Response Times**: < 100ms for notification queries
- **Database Performance**: Index usage > 95%
- **Memory Usage**: No significant increase
- **Error Rates**: < 0.1% for new endpoints

#### Run Performance Tests
```bash
# Run index performance validation
npm run test:notification-indexes

# Monitor slow query log
# Check MongoDB slow query log for queries > 100ms
```

## Rollback Procedures

### When to Rollback

Initiate rollback if any of the following occur:
- **Critical Errors**: 5xx errors > 1% on new endpoints
- **Performance Degradation**: Response times > 500ms
- **Data Corruption**: Any data integrity issues
- **Compatibility Issues**: Existing functionality broken

### Rollback Steps

#### Phase 1: Application Rollback
```bash
# Revert to previous application version
git checkout PREVIOUS_STABLE_TAG
npm run build

# Restart application
pm2 restart buzoku-backend
# OR
docker-compose up -d
```

#### Phase 2: Database Rollback (if needed)
```bash
# Only if database changes cause issues
# Run the rollback migration
npx ts-node -e "
import { SystemNotificationMigration } from './src/notifications/migrations/system-notification-migration';
import { connect } from 'mongoose';

async function rollback() {
  await connect(process.env.MONGODB_URI);
  const migration = new SystemNotificationMigration();
  await migration.rollback();
  process.exit(0);
}

rollback().catch(console.error);
"
```

#### Phase 3: Verify Rollback
```bash
# Verify application is working
curl -f http://localhost:3000/api/health

# Verify existing functionality
curl -f http://localhost:3000/api/notifications-preferences/507f1f77bcf86cd799439011
curl -f http://localhost:3000/api/app-notifications
```

### Data Recovery

If data corruption occurs:

1. **Stop Application**: Prevent further data changes
2. **Restore Backup**: Restore from pre-deployment backup
3. **Verify Integrity**: Run data integrity checks
4. **Restart Application**: Bring system back online
5. **Investigate**: Analyze root cause of corruption

## Monitoring and Alerting

### Key Metrics to Monitor

#### Application Metrics
- **Response Times**: P95 < 200ms for notification endpoints
- **Error Rates**: < 0.5% for all endpoints
- **Throughput**: Requests per second for new endpoints
- **Authentication Failures**: Monitor for security issues

#### Database Metrics
- **Query Performance**: Average execution time < 50ms
- **Index Usage**: > 95% of queries use indexes
- **Connection Pool**: Monitor connection usage
- **Disk Usage**: Monitor collection growth

#### Business Metrics
- **Notification Creation Rate**: Track notification volume
- **Read Rates**: Monitor notification engagement
- **Integration Success**: Track cross-module notification creation

### Alerting Rules

#### Critical Alerts (Immediate Response)
- Error rate > 5% for any endpoint
- Response time P95 > 1000ms
- Database connection failures
- Authentication system failures

#### Warning Alerts (Monitor Closely)
- Error rate > 1% for any endpoint
- Response time P95 > 500ms
- Unusual notification creation patterns
- Index performance degradation

### Monitoring Setup

#### Application Monitoring
```javascript
// Example monitoring setup (adjust for your monitoring system)
const monitoring = {
  endpoints: [
    '/api/notifications',
    '/api/notifications/mark-read',
    '/api/notifications/unread-count',
    '/api/notifications-preferences/*',
    '/api/app-notifications'
  ],
  metrics: ['response_time', 'error_rate', 'throughput'],
  alerts: {
    error_rate_threshold: 0.01,
    response_time_threshold: 500
  }
};
```

#### Database Monitoring
```javascript
// MongoDB monitoring queries
const dbMonitoring = {
  slowQueries: "db.setProfilingLevel(2, { slowms: 100 })",
  indexUsage: "db.system_notifications.aggregate([{ $indexStats: {} }])",
  collectionStats: "db.system_notifications.stats()"
};
```

## Troubleshooting

### Common Issues

#### 1. Index Creation Failures
**Symptoms**: Migration script fails, slow query performance
**Solutions**:
- Check MongoDB version compatibility
- Verify sufficient disk space
- Run index creation with background: true
- Check for existing conflicting indexes

#### 2. Authentication Issues
**Symptoms**: 401/403 errors on new endpoints
**Solutions**:
- Verify JWT token format and expiration
- Check guard configuration in controllers
- Validate user roles and permissions
- Review authentication middleware setup

#### 3. Performance Degradation
**Symptoms**: Slow response times, high CPU usage
**Solutions**:
- Check index usage with explain() queries
- Monitor database connection pool
- Review query patterns and optimization
- Consider adding additional indexes

#### 4. Cross-Module Integration Issues
**Symptoms**: Notifications not created on user actions
**Solutions**:
- Verify service injection in modules
- Check error logs for integration failures
- Validate notification creation parameters
- Test integration points individually

### Debug Commands

#### Check System Status
```bash
# Application health
curl http://localhost:3000/api/health

# Database connection
mongo --eval "db.adminCommand('ping')"

# Check indexes
mongo buzuko_db --eval "db.system_notifications.getIndexes()"
```

#### Performance Analysis
```bash
# Run performance tests
npm run test:notification-indexes

# Check slow queries
mongo buzuko_db --eval "db.system.profile.find().sort({ts:-1}).limit(5)"

# Analyze query performance
mongo buzuko_db --eval "
db.system_notifications.find({
  recipientType: 'client',
  recipientId: ObjectId('507f1f77bcf86cd799439011')
}).explain('executionStats')
"
```

## Success Criteria

### Deployment Success Indicators

- [ ] **All Tests Pass**: Compatibility validation score > 90%
- [ ] **Performance Targets Met**: Response times < 200ms P95
- [ ] **Zero Downtime**: Existing functionality unaffected
- [ ] **Integration Working**: Cross-module notifications created
- [ ] **Monitoring Active**: All alerts and dashboards operational

### Long-term Success Metrics

- **Notification Engagement**: > 70% read rate within 24 hours
- **System Reliability**: > 99.9% uptime for notification endpoints
- **Performance Stability**: Consistent response times over time
- **Error Rates**: < 0.1% error rate maintained

## Support and Escalation

### Contact Information

- **Primary Developer**: [Developer Name] - [email]
- **Database Team**: [DBA Team] - [email]
- **DevOps Team**: [DevOps Team] - [email]
- **On-Call Engineer**: [On-Call Contact] - [phone/slack]

### Escalation Path

1. **Level 1**: Development team handles routine issues
2. **Level 2**: Senior developer for complex technical issues
3. **Level 3**: Architecture team for system-wide impacts
4. **Level 4**: CTO/Engineering leadership for critical failures

---

*Last Updated: [Current Date]*
*Version: 1.0*
*Next Review: [Review Date]*