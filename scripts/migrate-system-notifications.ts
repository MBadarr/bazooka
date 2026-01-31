#!/usr/bin/env ts-node

/**
 * Standalone Migration Script for SystemNotification Indexes
 * 
 * This script can be run independently to create database indexes
 * for the system_notifications collection.
 * 
 * Usage:
 *   npm run migrate:notifications
 *   or
 *   npx ts-node scripts/migrate-system-notifications.ts
 * 
 * Environment Variables Required:
 *   - MONGODB_URI: MongoDB connection string
 */

import { connect, connection, Types } from 'mongoose';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

class SystemNotificationMigrator {
  private async connectToDatabase(): Promise<void> {
    const mongoUri = process.env.MONGODB_URI;
    
    if (!mongoUri) {
      throw new Error('MONGODB_URI environment variable is required');
    }

    console.log('🔌 Connecting to MongoDB...');
    await connect(mongoUri);
    console.log('✅ Connected to MongoDB successfully');
  }

  private async createIndexes(): Promise<void> {
    const collection = connection.db.collection('system_notifications');

    console.log('📋 Creating indexes for system_notifications collection...');

    const indexes = [
      // Compound indexes for efficient queries
      {
        key: { recipientType: 1, recipientId: 1, createdAt: -1 },
        options: { name: 'recipient_created_idx', background: true }
      },
      {
        key: { recipientType: 1, recipientId: 1, isRead: 1 },
        options: { name: 'recipient_read_status_idx', background: true }
      },
      {
        key: { notificationType: 1, createdAt: -1 },
        options: { name: 'notification_type_created_idx', background: true }
      },

      // Single field indexes
      {
        key: { recipientType: 1 },
        options: { name: 'recipient_type_idx', background: true }
      },
      {
        key: { recipientId: 1 },
        options: { name: 'recipient_id_idx', background: true }
      },
      {
        key: { notificationType: 1 },
        options: { name: 'notification_type_idx', background: true }
      },
      {
        key: { isRead: 1 },
        options: { name: 'is_read_idx', background: true }
      },

      // Sparse indexes for optional reference fields
      {
        key: { relatedOrderId: 1 },
        options: { name: 'related_order_idx', sparse: true, background: true }
      },
      {
        key: { relatedProductId: 1 },
        options: { name: 'related_product_idx', sparse: true, background: true }
      },
      {
        key: { relatedKycId: 1 },
        options: { name: 'related_kyc_idx', sparse: true, background: true }
      },
      {
        key: { relatedUserId: 1 },
        options: { name: 'related_user_idx', sparse: true, background: true }
      },

      // Performance indexes
      {
        key: { priority: 1, createdAt: -1 },
        options: { name: 'priority_created_idx', background: true }
      },
      {
        key: { readAt: 1 },
        options: { name: 'read_at_idx', sparse: true, background: true }
      }
    ];

    let successCount = 0;
    let skipCount = 0;

    for (const index of indexes) {
      try {
        await collection.createIndex(index.key, index.options);
        console.log(`✓ Created index: ${index.options.name}`);
        successCount++;
      } catch (error: any) {
        if (error.code === 85) {
          console.log(`✓ Index already exists: ${index.options.name}`);
          skipCount++;
        } else {
          console.error(`❌ Failed to create index ${index.options.name}: ${error.message}`);
          throw error;
        }
      }
    }

    console.log(`\n📊 Migration Summary:`);
    console.log(`   Created: ${successCount} indexes`);
    console.log(`   Skipped: ${skipCount} indexes (already existed)`);
    console.log(`   Total: ${indexes.length} indexes`);
  }

  private async validateIndexes(): Promise<void> {
    const collection = connection.db.collection('system_notifications');
    
    console.log('\n🔍 Validating indexes...');
    
    const indexes = await collection.listIndexes().toArray();
    
    console.log('\n📋 Current Indexes:');
    indexes.forEach((index, i) => {
      const keyStr = JSON.stringify(index.key);
      const sparse = index.sparse ? ' (sparse)' : '';
      console.log(`   ${i + 1}. ${index.name}: ${keyStr}${sparse}`);
    });

    // Validate critical indexes
    const criticalIndexes = [
      'recipient_created_idx',
      'recipient_read_status_idx', 
      'notification_type_created_idx'
    ];

    const existingIndexNames = indexes.map(idx => idx.name);
    
    for (const criticalIndex of criticalIndexes) {
      if (!existingIndexNames.includes(criticalIndex)) {
        throw new Error(`❌ Critical index missing: ${criticalIndex}`);
      }
    }

    console.log('\n✅ All critical indexes validated successfully');
  }

  private async testPerformance(): Promise<void> {
    const collection = connection.db.collection('system_notifications');
    
    console.log('\n🚀 Testing query performance...');

    const sampleRecipientId = new Types.ObjectId();

    try {
      // Test 1: Get notifications for recipient
      const start1 = Date.now();
      const explain1 = await collection.find({
        recipientType: 'client',
        recipientId: sampleRecipientId
      })
      .sort({ createdAt: -1 })
      .limit(20)
      .explain('executionStats');
      
      const time1 = Date.now() - start1;
      console.log(`   Query 1 (Get notifications): ${time1}ms - Used index: ${explain1.executionStats.winningPlan?.inputStage?.indexName || 'COLLECTION_SCAN'}`);

      // Test 2: Get unread count
      const start2 = Date.now();
      const explain2 = await collection.countDocuments({
        recipientType: 'client',
        recipientId: sampleRecipientId,
        isRead: false
      });
      
      const time2 = Date.now() - start2;
      console.log(`   Query 2 (Unread count): ${time2}ms`);

      console.log('\n✅ Performance testing completed');
    } catch (error: any) {
      console.error(`❌ Performance testing failed: ${error.message}`);
    }
  }

  async run(): Promise<void> {
    try {
      await this.connectToDatabase();
      await this.createIndexes();
      await this.validateIndexes();
      await this.testPerformance();
      
      console.log('\n🎉 SystemNotification migration completed successfully!');
      console.log('   The database is ready for the notification system.');
      
    } catch (error: any) {
      console.error(`\n💥 Migration failed: ${error.message}`);
      process.exit(1);
    } finally {
      await connection.close();
      console.log('\n🔌 Database connection closed');
    }
  }
}

// Run the migration if this script is executed directly
if (require.main === module) {
  const migrator = new SystemNotificationMigrator();
  migrator.run().catch((error) => {
    console.error('Migration script failed:', error);
    process.exit(1);
  });
}

export { SystemNotificationMigrator };