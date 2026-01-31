import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';

/**
 * SystemNotification Database Migration
 *
 * This service handles the creation and validation of database indexes
 * for the SystemNotification collection. It can be run during application
 * startup or as a standalone migration script.
 */
@Injectable()
export class SystemNotificationMigration {
  private readonly logger = new Logger(SystemNotificationMigration.name);

  constructor(@InjectConnection() private readonly connection: Connection) {}

  /**
   * Run the complete migration process
   */
  async runMigration(): Promise<void> {
    this.logger.log('Starting SystemNotification migration...');

    try {
      await this.createCollection();
      await this.createIndexes();
      await this.validateIndexes();

      this.logger.log('✅ SystemNotification migration completed successfully');
    } catch (error: any) {
      this.logger.error('❌ Migration failed:', error.message);
      throw error;
    }
  }

  /**
   * Create the system_notifications collection if it doesn't exist
   */
  private async createCollection(): Promise<void> {
    const collectionName = 'system_notifications';

    try {
      const collections = await (this.connection.db as any)
        .listCollections({ name: collectionName })
        .toArray();

      if (collections.length === 0) {
        await (this.connection.db as any).createCollection(collectionName);
        this.logger.log(`✓ Created collection: ${collectionName}`);
      } else {
        this.logger.log(`✓ Collection already exists: ${collectionName}`);
      }
    } catch (error: any) {
      this.logger.error(`Failed to create collection: ${error.message}`);
      throw error;
    }
  }

  /**
   * Create all required indexes for optimal query performance
   */
  private async createIndexes(): Promise<void> {
    const collection = (this.connection.db as any).collection('system_notifications');

    const indexes = [
      // Compound indexes for efficient queries
      {
        key: { recipientType: 1, recipientId: 1, createdAt: -1 },
        options: { name: 'recipient_created_idx', background: true },
      },
      {
        key: { recipientType: 1, recipientId: 1, isRead: 1 },
        options: { name: 'recipient_read_status_idx', background: true },
      },
      {
        key: { notificationType: 1, createdAt: -1 },
        options: { name: 'notification_type_created_idx', background: true },
      },

      // Single field indexes
      {
        key: { recipientType: 1 },
        options: { name: 'recipient_type_idx', background: true },
      },
      {
        key: { recipientId: 1 },
        options: { name: 'recipient_id_idx', background: true },
      },
      {
        key: { notificationType: 1 },
        options: { name: 'notification_type_idx', background: true },
      },
      {
        key: { isRead: 1 },
        options: { name: 'is_read_idx', background: true },
      },

      // Sparse indexes for optional reference fields
      {
        key: { relatedOrderId: 1 },
        options: { name: 'related_order_idx', sparse: true, background: true },
      },
      {
        key: { relatedProductId: 1 },
        options: { name: 'related_product_idx', sparse: true, background: true },
      },
      {
        key: { relatedKycId: 1 },
        options: { name: 'related_kyc_idx', sparse: true, background: true },
      },
      {
        key: { relatedUserId: 1 },
        options: { name: 'related_user_idx', sparse: true, background: true },
      },

      // Performance indexes
      {
        key: { priority: 1, createdAt: -1 },
        options: { name: 'priority_created_idx', background: true },
      },
      {
        key: { readAt: 1 },
        options: { name: 'read_at_idx', sparse: true, background: true },
      },
    ];

    for (const index of indexes) {
      try {
        await collection.createIndex(index.key, index.options);
        this.logger.log(`✓ Created index: ${index.options.name}`);
      } catch (error: any) {
        // Index might already exist, check if it's a duplicate key error
        if (error.code === 85) {
          this.logger.log(`✓ Index already exists: ${index.options.name}`);
        } else {
          this.logger.error(`Failed to create index ${index.options.name}: ${error.message}`);
          throw error;
        }
      }
    }
  }

  /**
   * Validate that all indexes were created successfully
   */
  private async validateIndexes(): Promise<void> {
    const collection = (this.connection.db as any).collection('system_notifications');

    try {
      const indexes = await collection.listIndexes().toArray();

      this.logger.log('📋 Index Summary:');
      indexes.forEach((index: any, i: any) => {
        this.logger.log(`${i + 1}. ${index.name}: ${JSON.stringify(index.key)}`);
      });

      // Validate critical indexes exist
      const criticalIndexes = [
        'recipient_created_idx',
        'recipient_read_status_idx',
        'notification_type_created_idx',
      ];

      const existingIndexNames = indexes.map((idx: any) => idx.name);

      for (const criticalIndex of criticalIndexes) {
        if (!existingIndexNames.includes(criticalIndex)) {
          throw new Error(`Critical index missing: ${criticalIndex}`);
        }
      }

      this.logger.log('✅ All critical indexes validated successfully');
    } catch (error: any) {
      this.logger.error(`Index validation failed: ${error.message}`);
      throw error;
    }
  }

  /**
   * Test index performance with sample queries
   */
  async testIndexPerformance(): Promise<void> {
    const collection = (this.connection.db as any).collection('system_notifications');

    this.logger.log('🔍 Testing index performance...');

    try {
      // Test query 1: Get notifications for recipient
      const explain1 = await collection
        .find({
          recipientType: 'client',
          recipientId: new (this.connection as any).Types.ObjectId(),
        })
        .sort({ createdAt: -1 })
        .limit(20)
        .explain('executionStats');

      this.logger.log(
        `Query 1 - Get notifications: ${explain1.executionStats.executionTimeMillis}ms`
      );

      // Test query 2: Get unread count
      const explain2 = await collection
        .find({
          recipientType: 'client',
          recipientId: new (this.connection as any).Types.ObjectId(),
          isRead: false,
        })
        .explain('executionStats');

      this.logger.log(`Query 2 - Unread count: ${explain2.executionStats.executionTimeMillis}ms`);

      this.logger.log('✅ Performance testing completed');
    } catch (error: any) {
      this.logger.error(`Performance testing failed: ${error.message}`);
      throw error;
    }
  }

  /**
   * Rollback migration by dropping indexes
   */
  async rollback(): Promise<void> {
    const collection = (this.connection.db as any).collection('system_notifications');

    this.logger.log('🔄 Rolling back SystemNotification migration...');

    try {
      const indexes = await collection.listIndexes().toArray();

      // Drop all indexes except the default _id index
      for (const index of indexes) {
        if (index.name !== '_id_') {
          await collection.dropIndex(index.name);
          this.logger.log(`✓ Dropped index: ${index.name}`);
        }
      }

      this.logger.log('✅ Migration rollback completed');
    } catch (error: any) {
      this.logger.error(`Rollback failed: ${error.message}`);
      throw error;
    }
  }
}
