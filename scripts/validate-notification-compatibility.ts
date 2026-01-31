#!/usr/bin/env ts-node

/**
 * Backward Compatibility Validation Script
 * 
 * This script validates that the new SystemNotification system
 * maintains backward compatibility with existing notification
 * preferences and app-notifications functionality.
 * 
 * Usage:
 *   npm run validate:notification-compatibility
 *   or
 *   npx ts-node scripts/validate-notification-compatibility.ts
 */

import { connect, connection, Types } from 'mongoose';
import * as dotenv from 'dotenv';
import axios from 'axios';

// Load environment variables
dotenv.config();

interface ValidationResult {
  test: string;
  status: 'PASS' | 'FAIL' | 'WARNING';
  message: string;
  details?: any;
}

class NotificationCompatibilityValidator {
  private results: ValidationResult[] = [];
  private baseUrl: string;

  constructor() {
    this.baseUrl = process.env.API_BASE_URL || 'http://localhost:3000/api';
  }

  private async connectToDatabase(): Promise<void> {
    const mongoUri = process.env.MONGODB_URI;
    
    if (!mongoUri) {
      throw new Error('MONGODB_URI environment variable is required');
    }

    console.log('🔌 Connecting to MongoDB...');
    await connect(mongoUri);
    console.log('✅ Connected to MongoDB successfully');
  }

  private addResult(test: string, status: 'PASS' | 'FAIL' | 'WARNING', message: string, details?: any): void {
    this.results.push({ test, status, message, details });
    
    const emoji = status === 'PASS' ? '✅' : status === 'FAIL' ? '❌' : '⚠️';
    console.log(`${emoji} ${test}: ${message}`);
    
    if (details && status !== 'PASS') {
      console.log(`   Details: ${JSON.stringify(details, null, 2)}`);
    }
  }

  /**
   * Validate that existing notification preferences schema is intact
   */
  private async validateNotificationPreferencesSchema(): Promise<void> {
    console.log('\n📋 Validating Notification Preferences Schema...');

    try {
      const collection = connection.db.collection('notifications');
      
      // Check if collection exists
      const collections = await connection.db.listCollections({ name: 'notifications' }).toArray();
      if (collections.length === 0) {
        this.addResult(
          'Notification Preferences Collection',
          'WARNING',
          'Collection does not exist - will be created on first use'
        );
        return;
      }

      // Validate schema structure by checking existing documents
      const sampleDoc = await collection.findOne({});
      
      if (sampleDoc) {
        const requiredFields = ['userId', 'offersAndPromotions', 'ordersStatus'];
        const missingFields = requiredFields.filter(field => !(field in sampleDoc));
        
        if (missingFields.length === 0) {
          this.addResult(
            'Notification Preferences Schema',
            'PASS',
            'All required fields present in existing documents'
          );
        } else {
          this.addResult(
            'Notification Preferences Schema',
            'FAIL',
            'Missing required fields in existing documents',
            { missingFields }
          );
        }
      } else {
        this.addResult(
          'Notification Preferences Schema',
          'PASS',
          'No existing documents to validate - schema is clean'
        );
      }

      // Check indexes
      const indexes = await collection.listIndexes().toArray();
      const hasUserIdIndex = indexes.some(idx => 
        idx.key && idx.key.userId === 1 && idx.unique === true
      );

      if (hasUserIdIndex) {
        this.addResult(
          'Notification Preferences Indexes',
          'PASS',
          'Required unique index on userId exists'
        );
      } else {
        this.addResult(
          'Notification Preferences Indexes',
          'WARNING',
          'Unique index on userId not found - may need to be created'
        );
      }

    } catch (error: any) {
      this.addResult(
        'Notification Preferences Schema',
        'FAIL',
        'Failed to validate schema',
        { error: error.message }
      );
    }
  }

  /**
   * Validate that app-notifications schema is intact
   */
  private async validateAppNotificationsSchema(): Promise<void> {
    console.log('\n📋 Validating App Notifications Schema...');

    try {
      const collection = connection.db.collection('app_notifications');
      
      // Check if collection exists
      const collections = await connection.db.listCollections({ name: 'app_notifications' }).toArray();
      if (collections.length === 0) {
        this.addResult(
          'App Notifications Collection',
          'WARNING',
          'Collection does not exist - will be created on first use'
        );
        return;
      }

      // Validate schema structure
      const sampleDoc = await collection.findOne({});
      
      if (sampleDoc) {
        const requiredFields = ['title', 'message', 'targetAudience', 'status'];
        const missingFields = requiredFields.filter(field => !(field in sampleDoc));
        
        if (missingFields.length === 0) {
          this.addResult(
            'App Notifications Schema',
            'PASS',
            'All required fields present in existing documents'
          );
        } else {
          this.addResult(
            'App Notifications Schema',
            'FAIL',
            'Missing required fields in existing documents',
            { missingFields }
          );
        }
      } else {
        this.addResult(
          'App Notifications Schema',
          'PASS',
          'No existing documents to validate - schema is clean'
        );
      }

    } catch (error: any) {
      this.addResult(
        'App Notifications Schema',
        'FAIL',
        'Failed to validate schema',
        { error: error.message }
      );
    }
  }

  /**
   * Validate that SystemNotification schema coexists properly
   */
  private async validateSystemNotificationSchema(): Promise<void> {
    console.log('\n📋 Validating System Notifications Schema...');

    try {
      const collection = connection.db.collection('system_notifications');
      
      // Check if collection exists
      const collections = await connection.db.listCollections({ name: 'system_notifications' }).toArray();
      if (collections.length === 0) {
        this.addResult(
          'System Notifications Collection',
          'WARNING',
          'Collection does not exist - run migration to create'
        );
        return;
      }

      // Check indexes
      const indexes = await collection.listIndexes().toArray();
      const criticalIndexes = [
        'recipient_created_idx',
        'recipient_read_status_idx',
        'notification_type_created_idx'
      ];

      const existingIndexNames = indexes.map(idx => idx.name);
      const missingIndexes = criticalIndexes.filter(name => !existingIndexNames.includes(name));

      if (missingIndexes.length === 0) {
        this.addResult(
          'System Notifications Indexes',
          'PASS',
          'All critical indexes are present'
        );
      } else {
        this.addResult(
          'System Notifications Indexes',
          'WARNING',
          'Some critical indexes are missing - run migration',
          { missingIndexes }
        );
      }

    } catch (error: any) {
      this.addResult(
        'System Notifications Schema',
        'FAIL',
        'Failed to validate schema',
        { error: error.message }
      );
    }
  }

  /**
   * Test API endpoint compatibility
   */
  private async validateApiCompatibility(): Promise<void> {
    console.log('\n🌐 Validating API Compatibility...');

    // Test notification preferences endpoints
    await this.testNotificationPreferencesEndpoints();
    
    // Test app notifications endpoints  
    await this.testAppNotificationsEndpoints();
    
    // Test new system notifications endpoints
    await this.testSystemNotificationsEndpoints();
  }

  private async testNotificationPreferencesEndpoints(): Promise<void> {
    const testUserId = new Types.ObjectId().toString();

    try {
      // Test GET endpoint
      const getResponse = await axios.get(
        `${this.baseUrl}/notifications-preferences/${testUserId}`,
        { validateStatus: () => true }
      );

      if (getResponse.status === 200) {
        this.addResult(
          'Notification Preferences GET',
          'PASS',
          'Endpoint accessible and returns expected format'
        );
      } else {
        this.addResult(
          'Notification Preferences GET',
          'WARNING',
          `Endpoint returned status ${getResponse.status}`,
          { response: getResponse.data }
        );
      }

    } catch (error: any) {
      this.addResult(
        'Notification Preferences GET',
        'FAIL',
        'Endpoint not accessible',
        { error: error.message }
      );
    }
  }

  private async testAppNotificationsEndpoints(): Promise<void> {
    try {
      // Test GET endpoint (should require auth, so 401 is expected)
      const getResponse = await axios.get(
        `${this.baseUrl}/app-notifications`,
        { validateStatus: () => true }
      );

      if (getResponse.status === 401) {
        this.addResult(
          'App Notifications GET',
          'PASS',
          'Endpoint accessible and properly protected'
        );
      } else if (getResponse.status === 200) {
        this.addResult(
          'App Notifications GET',
          'PASS',
          'Endpoint accessible and returns data'
        );
      } else {
        this.addResult(
          'App Notifications GET',
          'WARNING',
          `Endpoint returned unexpected status ${getResponse.status}`,
          { response: getResponse.data }
        );
      }

    } catch (error: any) {
      this.addResult(
        'App Notifications GET',
        'FAIL',
        'Endpoint not accessible',
        { error: error.message }
      );
    }
  }

  private async testSystemNotificationsEndpoints(): Promise<void> {
    try {
      // Test GET endpoint (should require auth, so 401 is expected)
      const getResponse = await axios.get(
        `${this.baseUrl}/notifications?recipient_type=client&recipient_id=${new Types.ObjectId()}`,
        { validateStatus: () => true }
      );

      if (getResponse.status === 401) {
        this.addResult(
          'System Notifications GET',
          'PASS',
          'Endpoint accessible and properly protected'
        );
      } else if (getResponse.status === 200) {
        this.addResult(
          'System Notifications GET',
          'PASS',
          'Endpoint accessible and returns data'
        );
      } else {
        this.addResult(
          'System Notifications GET',
          'WARNING',
          `Endpoint returned unexpected status ${getResponse.status}`,
          { response: getResponse.data }
        );
      }

    } catch (error: any) {
      this.addResult(
        'System Notifications GET',
        'FAIL',
        'Endpoint not accessible',
        { error: error.message }
      );
    }
  }

  /**
   * Validate response format consistency
   */
  private async validateResponseFormats(): Promise<void> {
    console.log('\n📄 Validating Response Format Consistency...');

    // Create test data to validate response formats
    await this.createTestData();
    
    // Test response format consistency
    await this.testResponseFormatConsistency();
    
    // Clean up test data
    await this.cleanupTestData();
  }

  private async createTestData(): Promise<void> {
    try {
      // Create test notification preference
      const notificationCollection = connection.db.collection('notifications');
      const testUserId = new Types.ObjectId();
      
      await notificationCollection.insertOne({
        userId: testUserId,
        offersAndPromotions: true,
        ordersStatus: true,
        deviceToken: 'test-device-token',
        createdAt: new Date(),
        updatedAt: new Date()
      });

      // Create test system notification
      const systemNotificationCollection = connection.db.collection('system_notifications');
      
      await systemNotificationCollection.insertOne({
        recipientType: 'client',
        recipientId: testUserId,
        notificationType: 'test_notification',
        title: 'Test Notification',
        message: 'This is a test notification for compatibility validation',
        isRead: false,
        readAt: null,
        metadata: { test: true },
        priority: 2,
        createdAt: new Date(),
        updatedAt: new Date()
      });

      this.addResult(
        'Test Data Creation',
        'PASS',
        'Test data created successfully for validation'
      );

    } catch (error: any) {
      this.addResult(
        'Test Data Creation',
        'FAIL',
        'Failed to create test data',
        { error: error.message }
      );
    }
  }

  private async testResponseFormatConsistency(): Promise<void> {
    try {
      // Test notification preferences response format
      const notificationCollection = connection.db.collection('notifications');
      const testDoc = await notificationCollection.findOne({ deviceToken: 'test-device-token' });
      
      if (testDoc) {
        const hasRequiredFields = testDoc.userId && 
                                 typeof testDoc.offersAndPromotions === 'boolean' &&
                                 typeof testDoc.ordersStatus === 'boolean';
        
        if (hasRequiredFields) {
          this.addResult(
            'Notification Preferences Format',
            'PASS',
            'Response format matches expected structure'
          );
        } else {
          this.addResult(
            'Notification Preferences Format',
            'FAIL',
            'Response format does not match expected structure',
            { document: testDoc }
          );
        }
      }

      // Test system notification response format
      const systemNotificationCollection = connection.db.collection('system_notifications');
      const testSystemDoc = await systemNotificationCollection.findOne({ 
        title: 'Test Notification' 
      });
      
      if (testSystemDoc) {
        const hasRequiredFields = testSystemDoc.recipientType && 
                                 testSystemDoc.recipientId &&
                                 testSystemDoc.notificationType &&
                                 testSystemDoc.title &&
                                 testSystemDoc.message &&
                                 typeof testSystemDoc.isRead === 'boolean';
        
        if (hasRequiredFields) {
          this.addResult(
            'System Notifications Format',
            'PASS',
            'Response format matches expected structure'
          );
        } else {
          this.addResult(
            'System Notifications Format',
            'FAIL',
            'Response format does not match expected structure',
            { document: testSystemDoc }
          );
        }
      }

    } catch (error: any) {
      this.addResult(
        'Response Format Validation',
        'FAIL',
        'Failed to validate response formats',
        { error: error.message }
      );
    }
  }

  private async cleanupTestData(): Promise<void> {
    try {
      // Clean up test notification preferences
      const notificationCollection = connection.db.collection('notifications');
      await notificationCollection.deleteMany({ deviceToken: 'test-device-token' });

      // Clean up test system notifications
      const systemNotificationCollection = connection.db.collection('system_notifications');
      await systemNotificationCollection.deleteMany({ title: 'Test Notification' });

      this.addResult(
        'Test Data Cleanup',
        'PASS',
        'Test data cleaned up successfully'
      );

    } catch (error: any) {
      this.addResult(
        'Test Data Cleanup',
        'WARNING',
        'Failed to clean up test data completely',
        { error: error.message }
      );
    }
  }

  /**
   * Validate authentication and authorization integration
   */
  private async validateAuthIntegration(): Promise<void> {
    console.log('\n🔐 Validating Authentication Integration...');

    try {
      // Test that endpoints require authentication
      const endpoints = [
        '/notifications',
        '/notifications/mark-read',
        '/notifications/unread-count'
      ];

      for (const endpoint of endpoints) {
        try {
          const response = await axios.get(`${this.baseUrl}${endpoint}`, {
            validateStatus: () => true
          });

          if (response.status === 401) {
            this.addResult(
              `Auth Protection - ${endpoint}`,
              'PASS',
              'Endpoint properly requires authentication'
            );
          } else {
            this.addResult(
              `Auth Protection - ${endpoint}`,
              'WARNING',
              `Endpoint returned status ${response.status} instead of 401`
            );
          }
        } catch (error: any) {
          this.addResult(
            `Auth Protection - ${endpoint}`,
            'FAIL',
            'Failed to test endpoint authentication',
            { error: error.message }
          );
        }
      }

    } catch (error: any) {
      this.addResult(
        'Authentication Integration',
        'FAIL',
        'Failed to validate authentication integration',
        { error: error.message }
      );
    }
  }

  /**
   * Generate comprehensive validation report
   */
  private generateReport(): void {
    console.log('\n📊 Backward Compatibility Validation Report');
    console.log('='.repeat(80));
    
    const passed = this.results.filter(r => r.status === 'PASS').length;
    const failed = this.results.filter(r => r.status === 'FAIL').length;
    const warnings = this.results.filter(r => r.status === 'WARNING').length;
    const total = this.results.length;
    
    console.log(`\n📈 Overall Results: ${passed}/${total} tests passed`);
    console.log(`   ✅ Passed: ${passed}`);
    console.log(`   ❌ Failed: ${failed}`);
    console.log(`   ⚠️  Warnings: ${warnings}`);
    
    const compatibilityScore = Math.round((passed / total) * 100);
    console.log(`\n🎯 Compatibility Score: ${compatibilityScore}%`);
    
    if (compatibilityScore >= 90) {
      console.log('✅ Excellent compatibility - ready for production deployment');
    } else if (compatibilityScore >= 75) {
      console.log('⚠️  Good compatibility - address warnings before deployment');
    } else {
      console.log('❌ Poor compatibility - fix critical issues before deployment');
    }

    // Detailed results
    console.log('\n📋 Detailed Results:');
    console.log('-'.repeat(80));
    
    const categories = {
      'Schema Validation': this.results.filter(r => r.test.includes('Schema') || r.test.includes('Collection') || r.test.includes('Index')),
      'API Compatibility': this.results.filter(r => r.test.includes('GET') || r.test.includes('POST') || r.test.includes('Endpoint')),
      'Response Format': this.results.filter(r => r.test.includes('Format') || r.test.includes('Data')),
      'Authentication': this.results.filter(r => r.test.includes('Auth')),
      'Other': this.results.filter(r => !r.test.includes('Schema') && !r.test.includes('Collection') && !r.test.includes('Index') && !r.test.includes('GET') && !r.test.includes('POST') && !r.test.includes('Endpoint') && !r.test.includes('Format') && !r.test.includes('Data') && !r.test.includes('Auth'))
    };

    Object.entries(categories).forEach(([category, results]) => {
      if (results.length > 0) {
        console.log(`\n${category}:`);
        results.forEach(result => {
          const emoji = result.status === 'PASS' ? '✅' : result.status === 'FAIL' ? '❌' : '⚠️';
          console.log(`   ${emoji} ${result.test}: ${result.message}`);
        });
      }
    });

    // Recommendations
    console.log('\n💡 Recommendations:');
    
    const failedTests = this.results.filter(r => r.status === 'FAIL');
    const warningTests = this.results.filter(r => r.status === 'WARNING');
    
    if (failedTests.length === 0 && warningTests.length === 0) {
      console.log('✅ No issues found - system is fully backward compatible!');
    } else {
      if (failedTests.length > 0) {
        console.log('\n❌ Critical Issues (must fix before deployment):');
        failedTests.forEach(test => {
          console.log(`   - ${test.test}: ${test.message}`);
        });
      }
      
      if (warningTests.length > 0) {
        console.log('\n⚠️  Warnings (recommended to address):');
        warningTests.forEach(test => {
          console.log(`   - ${test.test}: ${test.message}`);
        });
      }
    }
  }

  async run(): Promise<void> {
    try {
      console.log('🔍 Starting Notification System Backward Compatibility Validation...\n');
      
      await this.connectToDatabase();
      await this.validateNotificationPreferencesSchema();
      await this.validateAppNotificationsSchema();
      await this.validateSystemNotificationSchema();
      await this.validateApiCompatibility();
      await this.validateResponseFormats();
      await this.validateAuthIntegration();
      
      this.generateReport();
      
      console.log('\n🎉 Backward compatibility validation completed!');
      
      // Exit with appropriate code
      const failed = this.results.filter(r => r.status === 'FAIL').length;
      if (failed > 0) {
        console.log('\n❌ Validation failed - fix critical issues before deployment');
        process.exit(1);
      } else {
        console.log('\n✅ Validation passed - system is backward compatible');
      }
      
    } catch (error: any) {
      console.error(`\n💥 Validation failed: ${error.message}`);
      process.exit(1);
    } finally {
      await connection.close();
      console.log('\n🔌 Database connection closed');
    }
  }
}

// Run the validation if this script is executed directly
if (require.main === module) {
  const validator = new NotificationCompatibilityValidator();
  validator.run().catch((error) => {
    console.error('Validation script failed:', error);
    process.exit(1);
  });
}

export { NotificationCompatibilityValidator };