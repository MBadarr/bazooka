#!/usr/bin/env ts-node

/**
 * Test Script for SystemNotification Index Performance
 * 
 * This script creates sample data and tests query performance
 * to validate that indexes are working correctly.
 * 
 * Usage:
 *   npm run test:notification-indexes
 *   or
 *   npx ts-node scripts/test-notification-indexes.ts
 */

import { connect, connection, Types } from 'mongoose';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

interface TestResult {
  query: string;
  executionTimeMs: number;
  docsExamined: number;
  docsReturned: number;
  indexUsed: string;
  efficient: boolean;
}

class NotificationIndexTester {
  private testResults: TestResult[] = [];

  private async connectToDatabase(): Promise<void> {
    const mongoUri = process.env.MONGODB_URI;
    
    if (!mongoUri) {
      throw new Error('MONGODB_URI environment variable is required');
    }

    console.log('🔌 Connecting to MongoDB...');
    await connect(mongoUri);
    console.log('✅ Connected to MongoDB successfully');
  }

  private async createSampleData(): Promise<void> {
    const collection = connection.db.collection('system_notifications');
    
    console.log('📝 Creating sample notification data...');

    // Clear existing test data
    await collection.deleteMany({ title: { $regex: /^TEST_/ } });

    const sampleData = [];
    const recipientTypes = ['admin', 'vendor', 'client'];
    const notificationTypes = [
      'new_user_registered',
      'user_verified', 
      'new_order_created',
      'order_status_updated',
      'kyc_approved'
    ];

    // Create 1000 sample notifications
    for (let i = 0; i < 1000; i++) {
      const recipientType = recipientTypes[i % recipientTypes.length];
      const notificationType = notificationTypes[i % notificationTypes.length];
      
      sampleData.push({
        recipientType,
        recipientId: new Types.ObjectId(),
        notificationType,
        title: `TEST_Notification ${i + 1}`,
        message: `This is a test notification message ${i + 1}`,
        isRead: Math.random() > 0.7, // 30% read rate
        readAt: Math.random() > 0.7 ? new Date() : null,
        relatedOrderId: Math.random() > 0.5 ? new Types.ObjectId() : null,
        relatedProductId: Math.random() > 0.8 ? new Types.ObjectId() : null,
        relatedKycId: Math.random() > 0.9 ? new Types.ObjectId() : null,
        relatedUserId: Math.random() > 0.6 ? new Types.ObjectId() : null,
        metadata: {
          testData: true,
          priority: Math.floor(Math.random() * 4) + 1
        },
        priority: Math.floor(Math.random() * 4) + 1,
        createdAt: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000), // Random date within last 30 days
        updatedAt: new Date()
      });
    }

    await collection.insertMany(sampleData);
    console.log(`✅ Created ${sampleData.length} sample notifications`);
  }

  private async testQuery(
    queryName: string,
    query: any,
    options: any = {}
  ): Promise<void> {
    const collection = connection.db.collection('system_notifications');
    
    console.log(`\n🔍 Testing: ${queryName}`);
    
    const startTime = Date.now();
    
    let cursor = collection.find(query);
    
    if (options.sort) {
      cursor = cursor.sort(options.sort);
    }
    
    if (options.limit) {
      cursor = cursor.limit(options.limit);
    }

    const explain = await cursor.explain('executionStats');
    const executionTime = Date.now() - startTime;
    
    const stats = explain.executionStats;
    const indexUsed = stats.winningPlan?.inputStage?.indexName || 
                     stats.winningPlan?.stage || 
                     'COLLECTION_SCAN';
    
    const result: TestResult = {
      query: queryName,
      executionTimeMs: executionTime,
      docsExamined: stats.totalDocsExamined || 0,
      docsReturned: stats.totalDocsReturned || 0,
      indexUsed,
      efficient: indexUsed !== 'COLLECTION_SCAN' && 
                (stats.totalDocsExamined || 0) <= (stats.totalDocsReturned || 0) * 2
    };

    this.testResults.push(result);

    const efficiency = result.efficient ? '✅' : '❌';
    console.log(`   ${efficiency} Time: ${result.executionTimeMs}ms`);
    console.log(`   📊 Examined: ${result.docsExamined}, Returned: ${result.docsReturned}`);
    console.log(`   🔍 Index: ${result.indexUsed}`);
  }

  private async runPerformanceTests(): Promise<void> {
    console.log('\n🚀 Running performance tests...');

    const sampleRecipientId = new Types.ObjectId();
    const sampleOrderId = new Types.ObjectId();

    // Test 1: Get notifications for recipient (should use recipient_created_idx)
    await this.testQuery(
      'Get user notifications',
      {
        recipientType: 'client',
        recipientId: sampleRecipientId
      },
      {
        sort: { createdAt: -1 },
        limit: 20
      }
    );

    // Test 2: Get unread count (should use recipient_read_status_idx)
    await this.testQuery(
      'Get unread count',
      {
        recipientType: 'client',
        recipientId: sampleRecipientId,
        isRead: false
      }
    );

    // Test 3: Get notifications by type (should use notification_type_created_idx)
    await this.testQuery(
      'Get notifications by type',
      {
        notificationType: 'new_order_created'
      },
      {
        sort: { createdAt: -1 },
        limit: 50
      }
    );

    // Test 4: Get order-related notifications (should use related_order_idx)
    await this.testQuery(
      'Get order notifications',
      {
        relatedOrderId: sampleOrderId
      }
    );

    // Test 5: Get high-priority notifications (should use priority_created_idx)
    await this.testQuery(
      'Get priority notifications',
      {
        priority: 4
      },
      {
        sort: { createdAt: -1 },
        limit: 10
      }
    );

    // Test 6: Complex query with multiple filters
    await this.testQuery(
      'Complex filtered query',
      {
        recipientType: 'vendor',
        isRead: false,
        notificationType: { $in: ['order_received', 'kyc_approved'] }
      },
      {
        sort: { createdAt: -1 },
        limit: 25
      }
    );

    // Test 7: Date range query
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    await this.testQuery(
      'Date range query',
      {
        recipientType: 'admin',
        createdAt: { $gte: thirtyDaysAgo }
      },
      {
        sort: { createdAt: -1 }
      }
    );
  }

  private generateReport(): void {
    console.log('\n📊 Performance Test Report');
    console.log('=' .repeat(80));
    
    const efficient = this.testResults.filter(r => r.efficient).length;
    const total = this.testResults.length;
    
    console.log(`\n📈 Overall Performance: ${efficient}/${total} queries efficient (${Math.round(efficient/total*100)}%)`);
    
    console.log('\n📋 Detailed Results:');
    console.log('-'.repeat(80));
    console.log('Query'.padEnd(25) + 'Time(ms)'.padEnd(10) + 'Examined'.padEnd(10) + 'Returned'.padEnd(10) + 'Index'.padEnd(25));
    console.log('-'.repeat(80));
    
    this.testResults.forEach(result => {
      const status = result.efficient ? '✅' : '❌';
      const query = result.query.substring(0, 23).padEnd(25);
      const time = result.executionTimeMs.toString().padEnd(10);
      const examined = result.docsExamined.toString().padEnd(10);
      const returned = result.docsReturned.toString().padEnd(10);
      const index = result.indexUsed.substring(0, 23).padEnd(25);
      
      console.log(`${status} ${query}${time}${examined}${returned}${index}`);
    });

    console.log('\n🎯 Performance Recommendations:');
    
    const inefficientQueries = this.testResults.filter(r => !r.efficient);
    if (inefficientQueries.length === 0) {
      console.log('✅ All queries are performing efficiently!');
    } else {
      console.log('❌ The following queries need optimization:');
      inefficientQueries.forEach(result => {
        console.log(`   - ${result.query}: ${result.indexUsed}`);
      });
    }

    const slowQueries = this.testResults.filter(r => r.executionTimeMs > 50);
    if (slowQueries.length > 0) {
      console.log('\n⚠️  Slow queries (>50ms):');
      slowQueries.forEach(result => {
        console.log(`   - ${result.query}: ${result.executionTimeMs}ms`);
      });
    }
  }

  private async cleanup(): Promise<void> {
    const collection = connection.db.collection('system_notifications');
    
    console.log('\n🧹 Cleaning up test data...');
    const result = await collection.deleteMany({ title: { $regex: /^TEST_/ } });
    console.log(`✅ Deleted ${result.deletedCount} test notifications`);
  }

  async run(): Promise<void> {
    try {
      await this.connectToDatabase();
      await this.createSampleData();
      await this.runPerformanceTests();
      this.generateReport();
      await this.cleanup();
      
      console.log('\n🎉 Index performance testing completed!');
      
    } catch (error: any) {
      console.error(`\n💥 Testing failed: ${error.message}`);
      process.exit(1);
    } finally {
      await connection.close();
      console.log('\n🔌 Database connection closed');
    }
  }
}

// Run the test if this script is executed directly
if (require.main === module) {
  const tester = new NotificationIndexTester();
  tester.run().catch((error) => {
    console.error('Test script failed:', error);
    process.exit(1);
  });
}

export { NotificationIndexTester };