#!/usr/bin/env ts-node

/**
 * Integration Test for Complete Notification System
 * 
 * This script tests the integration between all notification components:
 * - Notification Preferences (existing)
 * - App Notifications (existing) 
 * - System Notifications (new)
 * 
 * Usage:
 *   npm run test:notification-integration
 *   or
 *   npx ts-node scripts/integration-test-notifications.ts
 */

import { connect, connection, Types } from 'mongoose';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

interface TestResult {
  component: string;
  test: string;
  status: 'PASS' | 'FAIL';
  message: string;
  duration: number;
}

class NotificationIntegrationTester {
  private results: TestResult[] = [];
  private testUserId: Types.ObjectId;
  private testOrderId: Types.ObjectId;
  private testProductId: Types.ObjectId;

  constructor() {
    this.testUserId = new Types.ObjectId();
    this.testOrderId = new Types.ObjectId();
    this.testProductId = new Types.ObjectId();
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

  private addResult(component: string, test: string, status: 'PASS' | 'FAIL', message: string, duration: number): void {
    this.results.push({ component, test, status, message, duration });
    
    const emoji = status === 'PASS' ? '✅' : '❌';
    console.log(`${emoji} [${component}] ${test}: ${message} (${duration}ms)`);
  }

  private async runTest(component: string, testName: string, testFn: () => Promise<void>): Promise<void> {
    const startTime = Date.now();
    
    try {
      await testFn();
      const duration = Date.now() - startTime;
      this.addResult(component, testName, 'PASS', 'Test completed successfully', duration);
    } catch (error: any) {
      const duration = Date.now() - startTime;
      this.addResult(component, testName, 'FAIL', error.message, duration);
    }
  }

  /**
   * Test Notification Preferences functionality
   */
  private async testNotificationPreferences(): Promise<void> {
    console.log('\n📋 Testing Notification Preferences...');

    await this.runTest('Notification Preferences', 'Create Preference', async () => {
      const collection = connection.db.collection('notifications');
      
      const preferenceData = {
        userId: this.testUserId,
        offersAndPromotions: true,
        ordersStatus: true,
        deviceToken: 'test-device-token-integration',
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await collection.insertOne(preferenceData);
      
      // Verify creation
      const created = await collection.findOne({ userId: this.testUserId });
      if (!created) {
        throw new Error('Failed to create notification preference');
      }
    });

    await this.runTest('Notification Preferences', 'Read Preference', async () => {
      const collection = connection.db.collection('notifications');
      
      const preference = await collection.findOne({ userId: this.testUserId });
      if (!preference) {
        throw new Error('Notification preference not found');
      }
      
      if (!preference.offersAndPromotions || !preference.ordersStatus) {
        throw new Error('Preference data is incorrect');
      }
    });

    await this.runTest('Notification Preferences', 'Update Preference', async () => {
      const collection = connection.db.collection('notifications');
      
      const updateResult = await collection.updateOne(
        { userId: this.testUserId },
        { 
          $set: { 
            offersAndPromotions: false,
            updatedAt: new Date()
          }
        }
      );

      if (updateResult.modifiedCount !== 1) {
        throw new Error('Failed to update notification preference');
      }

      // Verify update
      const updated = await collection.findOne({ userId: this.testUserId });
      if (updated?.offersAndPromotions !== false) {
        throw new Error('Preference update was not applied correctly');
      }
    });
  }

  /**
   * Test App Notifications functionality
   */
  private async testAppNotifications(): Promise<void> {
    console.log('\n📱 Testing App Notifications...');

    let testAppNotificationId: Types.ObjectId;

    await this.runTest('App Notifications', 'Create App Notification', async () => {
      const collection = connection.db.collection('app_notifications');
      
      const appNotificationData = {
        title: 'Integration Test Notification',
        message: 'This is a test app notification for integration testing',
        targetAudience: 'clients',
        status: 'draft',
        createdBy: this.testUserId,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const result = await collection.insertOne(appNotificationData);
      testAppNotificationId = result.insertedId as Types.ObjectId;
      
      // Verify creation
      const created = await collection.findOne({ _id: testAppNotificationId });
      if (!created) {
        throw new Error('Failed to create app notification');
      }
    });

    await this.runTest('App Notifications', 'Update App Notification Status', async () => {
      const collection = connection.db.collection('app_notifications');
      
      const updateResult = await collection.updateOne(
        { _id: testAppNotificationId },
        { 
          $set: { 
            status: 'send',
            updatedAt: new Date()
          }
        }
      );

      if (updateResult.modifiedCount !== 1) {
        throw new Error('Failed to update app notification status');
      }

      // Verify update
      const updated = await collection.findOne({ _id: testAppNotificationId });
      if (updated?.status !== 'send') {
        throw new Error('App notification status update was not applied correctly');
      }
    });

    await this.runTest('App Notifications', 'Query App Notifications', async () => {
      const collection = connection.db.collection('app_notifications');
      
      const notifications = await collection.find({
        targetAudience: 'clients',
        status: 'send'
      }).toArray();

      if (notifications.length === 0) {
        throw new Error('No app notifications found with expected criteria');
      }

      const testNotification = notifications.find(n => 
        n._id.toString() === testAppNotificationId.toString()
      );

      if (!testNotification) {
        throw new Error('Test app notification not found in query results');
      }
    });
  }

  /**
   * Test System Notifications functionality
   */
  private async testSystemNotifications(): Promise<void> {
    console.log('\n🔔 Testing System Notifications...');

    let testSystemNotificationIds: Types.ObjectId[] = [];

    await this.runTest('System Notifications', 'Create System Notification', async () => {
      const collection = connection.db.collection('system_notifications');
      
      const systemNotificationData = {
        recipientType: 'client',
        recipientId: this.testUserId,
        notificationType: 'order_status_changed',
        title: 'Order Status Updated',
        message: 'Your order status has been updated to processing',
        isRead: false,
        readAt: null,
        relatedOrderId: this.testOrderId,
        metadata: {
          orderNumber: 'ORD-12345',
          newStatus: 'processing',
          testData: true
        },
        priority: 2,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const result = await collection.insertOne(systemNotificationData);
      testSystemNotificationIds.push(result.insertedId as Types.ObjectId);
      
      // Verify creation
      const created = await collection.findOne({ _id: result.insertedId });
      if (!created) {
        throw new Error('Failed to create system notification');
      }
    });

    await this.runTest('System Notifications', 'Create Multiple System Notifications', async () => {
      const collection = connection.db.collection('system_notifications');
      
      const notifications = [
        {
          recipientType: 'admin',
          recipientId: new Types.ObjectId(),
          notificationType: 'new_user_registered',
          title: 'New User Registration',
          message: 'A new user has registered on the platform',
          isRead: false,
          readAt: null,
          relatedUserId: this.testUserId,
          metadata: { testData: true },
          priority: 2,
          createdAt: new Date(),
          updatedAt: new Date()
        },
        {
          recipientType: 'vendor',
          recipientId: new Types.ObjectId(),
          notificationType: 'new_product_added',
          title: 'New Product Added',
          message: 'A new product has been added to your store',
          isRead: false,
          readAt: null,
          relatedProductId: this.testProductId,
          metadata: { testData: true },
          priority: 1,
          createdAt: new Date(),
          updatedAt: new Date()
        }
      ];

      const result = await collection.insertMany(notifications);
      testSystemNotificationIds.push(...Object.values(result.insertedIds) as Types.ObjectId[]);
      
      if (result.insertedCount !== 2) {
        throw new Error('Failed to create multiple system notifications');
      }
    });

    await this.runTest('System Notifications', 'Query System Notifications with Pagination', async () => {
      const collection = connection.db.collection('system_notifications');
      
      // Test pagination query
      const notifications = await collection.find({
        recipientType: 'client',
        recipientId: this.testUserId
      })
      .sort({ createdAt: -1 })
      .limit(10)
      .toArray();

      if (notifications.length === 0) {
        throw new Error('No system notifications found for test user');
      }

      // Verify the notification we created is in the results
      const testNotification = notifications.find(n => 
        testSystemNotificationIds.some(id => id.toString() === n._id.toString())
      );

      if (!testNotification) {
        throw new Error('Test system notification not found in query results');
      }
    });

    await this.runTest('System Notifications', 'Filter by Read Status', async () => {
      const collection = connection.db.collection('system_notifications');
      
      // Count unread notifications
      const unreadCount = await collection.countDocuments({
        recipientType: 'client',
        recipientId: this.testUserId,
        isRead: false
      });

      if (unreadCount === 0) {
        throw new Error('No unread notifications found for test user');
      }

      // Query unread notifications
      const unreadNotifications = await collection.find({
        recipientType: 'client',
        recipientId: this.testUserId,
        isRead: false
      }).toArray();

      if (unreadNotifications.length !== unreadCount) {
        throw new Error('Unread notification count mismatch');
      }
    });

    await this.runTest('System Notifications', 'Mark Notifications as Read', async () => {
      const collection = connection.db.collection('system_notifications');
      
      const readAt = new Date();
      
      // Mark notifications as read
      const updateResult = await collection.updateMany(
        {
          _id: { $in: testSystemNotificationIds },
          isRead: false
        },
        {
          $set: {
            isRead: true,
            readAt: readAt
          }
        }
      );

      if (updateResult.modifiedCount === 0) {
        throw new Error('No notifications were marked as read');
      }

      // Verify the update
      const readNotifications = await collection.find({
        _id: { $in: testSystemNotificationIds },
        isRead: true
      }).toArray();

      if (readNotifications.length === 0) {
        throw new Error('Notifications were not properly marked as read');
      }
    });

    await this.runTest('System Notifications', 'Query by Related Entity', async () => {
      const collection = connection.db.collection('system_notifications');
      
      // Query by related order ID
      const orderNotifications = await collection.find({
        relatedOrderId: this.testOrderId
      }).toArray();

      if (orderNotifications.length === 0) {
        throw new Error('No notifications found for related order');
      }

      // Query by related product ID
      const productNotifications = await collection.find({
        relatedProductId: this.testProductId
      }).toArray();

      if (productNotifications.length === 0) {
        throw new Error('No notifications found for related product');
      }
    });
  }

  /**
   * Test index performance
   */
  private async testIndexPerformance(): Promise<void> {
    console.log('\n⚡ Testing Index Performance...');

    await this.runTest('Index Performance', 'Primary Query Index', async () => {
      const collection = connection.db.collection('system_notifications');
      
      const explain = await collection.find({
        recipientType: 'client',
        recipientId: this.testUserId
      })
      .sort({ createdAt: -1 })
      .limit(20)
      .explain('executionStats');

      const stats = explain.executionStats;
      const indexUsed = stats.winningPlan?.inputStage?.indexName;
      
      if (!indexUsed || indexUsed === 'COLLECTION_SCAN') {
        throw new Error('Query did not use an index');
      }

      if (stats.executionTimeMillis > 100) {
        throw new Error(`Query too slow: ${stats.executionTimeMillis}ms`);
      }
    });

    await this.runTest('Index Performance', 'Unread Count Query', async () => {
      const collection = connection.db.collection('system_notifications');
      
      const startTime = Date.now();
      
      const count = await collection.countDocuments({
        recipientType: 'client',
        recipientId: this.testUserId,
        isRead: false
      });

      const duration = Date.now() - startTime;
      
      if (duration > 50) {
        throw new Error(`Count query too slow: ${duration}ms`);
      }

      if (typeof count !== 'number') {
        throw new Error('Count query did not return a number');
      }
    });

    await this.runTest('Index Performance', 'Related Entity Query', async () => {
      const collection = connection.db.collection('system_notifications');
      
      const startTime = Date.now();
      
      const notifications = await collection.find({
        relatedOrderId: this.testOrderId
      }).toArray();

      const duration = Date.now() - startTime;
      
      if (duration > 50) {
        throw new Error(`Related entity query too slow: ${duration}ms`);
      }

      if (!Array.isArray(notifications)) {
        throw new Error('Related entity query did not return an array');
      }
    });
  }

  /**
   * Test cross-component integration
   */
  private async testCrossComponentIntegration(): Promise<void> {
    console.log('\n🔗 Testing Cross-Component Integration...');

    await this.runTest('Integration', 'Notification Preferences + System Notifications', async () => {
      const preferencesCollection = connection.db.collection('notifications');
      const systemCollection = connection.db.collection('system_notifications');
      
      // Get user preferences
      const preferences = await preferencesCollection.findOne({ userId: this.testUserId });
      if (!preferences) {
        throw new Error('User preferences not found');
      }

      // Get user system notifications
      const systemNotifications = await systemCollection.find({
        recipientType: 'client',
        recipientId: this.testUserId
      }).toArray();

      if (systemNotifications.length === 0) {
        throw new Error('No system notifications found for user');
      }

      // Verify data consistency
      if (!preferences.userId.equals(this.testUserId)) {
        throw new Error('User ID mismatch between preferences and system notifications');
      }
    });

    await this.runTest('Integration', 'App Notifications + System Notifications Coexistence', async () => {
      const appCollection = connection.db.collection('app_notifications');
      const systemCollection = connection.db.collection('system_notifications');
      
      // Verify both collections exist and have data
      const appCount = await appCollection.countDocuments({});
      const systemCount = await systemCollection.countDocuments({});
      
      if (appCount === 0) {
        throw new Error('No app notifications found');
      }

      if (systemCount === 0) {
        throw new Error('No system notifications found');
      }

      // Verify collections don't interfere with each other
      const appNotifications = await appCollection.find({}).limit(5).toArray();
      const systemNotifications = await systemCollection.find({}).limit(5).toArray();

      if (appNotifications.some(n => n.recipientType)) {
        throw new Error('App notifications have system notification fields');
      }

      if (systemNotifications.some(n => n.targetAudience)) {
        throw new Error('System notifications have app notification fields');
      }
    });
  }

  /**
   * Clean up test data
   */
  private async cleanup(): Promise<void> {
    console.log('\n🧹 Cleaning up test data...');

    try {
      // Clean up notification preferences
      const preferencesCollection = connection.db.collection('notifications');
      await preferencesCollection.deleteMany({ userId: this.testUserId });

      // Clean up app notifications
      const appCollection = connection.db.collection('app_notifications');
      await appCollection.deleteMany({ 
        title: 'Integration Test Notification'
      });

      // Clean up system notifications
      const systemCollection = connection.db.collection('system_notifications');
      await systemCollection.deleteMany({
        $or: [
          { recipientId: this.testUserId },
          { relatedOrderId: this.testOrderId },
          { relatedProductId: this.testProductId },
          { 'metadata.testData': true }
        ]
      });

      console.log('✅ Test data cleaned up successfully');
    } catch (error: any) {
      console.log(`⚠️  Cleanup warning: ${error.message}`);
    }
  }

  /**
   * Generate test report
   */
  private generateReport(): void {
    console.log('\n📊 Integration Test Report');
    console.log('='.repeat(80));
    
    const passed = this.results.filter(r => r.status === 'PASS').length;
    const failed = this.results.filter(r => r.status === 'FAIL').length;
    const total = this.results.length;
    
    console.log(`\n📈 Overall Results: ${passed}/${total} tests passed`);
    console.log(`   ✅ Passed: ${passed}`);
    console.log(`   ❌ Failed: ${failed}`);
    
    const successRate = Math.round((passed / total) * 100);
    console.log(`\n🎯 Success Rate: ${successRate}%`);
    
    // Performance summary
    const avgDuration = Math.round(
      this.results.reduce((sum, r) => sum + r.duration, 0) / this.results.length
    );
    console.log(`⚡ Average Test Duration: ${avgDuration}ms`);

    // Component breakdown
    console.log('\n📋 Results by Component:');
    const components = [...new Set(this.results.map(r => r.component))];
    
    components.forEach(component => {
      const componentResults = this.results.filter(r => r.component === component);
      const componentPassed = componentResults.filter(r => r.status === 'PASS').length;
      const componentTotal = componentResults.length;
      
      console.log(`   ${component}: ${componentPassed}/${componentTotal} passed`);
    });

    // Failed tests
    const failedTests = this.results.filter(r => r.status === 'FAIL');
    if (failedTests.length > 0) {
      console.log('\n❌ Failed Tests:');
      failedTests.forEach(test => {
        console.log(`   - [${test.component}] ${test.test}: ${test.message}`);
      });
    }

    // Success criteria
    if (successRate >= 95) {
      console.log('\n✅ Integration test PASSED - System is ready for deployment');
    } else if (successRate >= 80) {
      console.log('\n⚠️  Integration test PARTIAL - Address failures before deployment');
    } else {
      console.log('\n❌ Integration test FAILED - Fix critical issues before deployment');
    }
  }

  async run(): Promise<void> {
    try {
      console.log('🚀 Starting Notification System Integration Test...\n');
      
      await this.connectToDatabase();
      await this.testNotificationPreferences();
      await this.testAppNotifications();
      await this.testSystemNotifications();
      await this.testIndexPerformance();
      await this.testCrossComponentIntegration();
      
      this.generateReport();
      
      console.log('\n🎉 Integration testing completed!');
      
      // Exit with appropriate code
      const failed = this.results.filter(r => r.status === 'FAIL').length;
      if (failed > 0) {
        process.exit(1);
      }
      
    } catch (error: any) {
      console.error(`\n💥 Integration test failed: ${error.message}`);
      process.exit(1);
    } finally {
      await this.cleanup();
      await connection.close();
      console.log('\n🔌 Database connection closed');
    }
  }
}

// Run the test if this script is executed directly
if (require.main === module) {
  const tester = new NotificationIntegrationTester();
  tester.run().catch((error) => {
    console.error('Integration test script failed:', error);
    process.exit(1);
  });
}

export { NotificationIntegrationTester };