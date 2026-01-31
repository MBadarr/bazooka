/**
 * Database Migration Script: Create SystemNotification Indexes
 * 
 * This script creates all required indexes for the system_notifications collection
 * to ensure optimal query performance for the notification management system.
 * 
 * Run this script using MongoDB shell or a migration tool before deploying
 * the notification system to production.
 */

// Connect to your MongoDB database
// Example: use buzoku_db

// Create the system_notifications collection if it doesn't exist
db.createCollection("system_notifications");

print("Creating indexes for system_notifications collection...");

try {
  // Compound indexes for efficient queries
  
  // Primary query pattern: Get notifications for a specific recipient ordered by creation date
  db.system_notifications.createIndex(
    { recipientType: 1, recipientId: 1, createdAt: -1 },
    { 
      name: "recipient_created_idx",
      background: true 
    }
  );
  print("✓ Created compound index: recipientType + recipientId + createdAt");

  // Query pattern: Get unread notifications for a specific recipient
  db.system_notifications.createIndex(
    { recipientType: 1, recipientId: 1, isRead: 1 },
    { 
      name: "recipient_read_status_idx",
      background: true 
    }
  );
  print("✓ Created compound index: recipientType + recipientId + isRead");

  // Query pattern: Get notifications by type ordered by creation date
  db.system_notifications.createIndex(
    { notificationType: 1, createdAt: -1 },
    { 
      name: "notification_type_created_idx",
      background: true 
    }
  );
  print("✓ Created compound index: notificationType + createdAt");

  // Single field indexes (already created by Mongoose schema decorators)
  
  // Individual recipient type queries
  db.system_notifications.createIndex(
    { recipientType: 1 },
    { 
      name: "recipient_type_idx",
      background: true 
    }
  );
  print("✓ Created single field index: recipientType");

  // Individual recipient ID queries
  db.system_notifications.createIndex(
    { recipientId: 1 },
    { 
      name: "recipient_id_idx",
      background: true 
    }
  );
  print("✓ Created single field index: recipientId");

  // Notification type queries
  db.system_notifications.createIndex(
    { notificationType: 1 },
    { 
      name: "notification_type_idx",
      background: true 
    }
  );
  print("✓ Created single field index: notificationType");

  // Read status queries
  db.system_notifications.createIndex(
    { isRead: 1 },
    { 
      name: "is_read_idx",
      background: true 
    }
  );
  print("✓ Created single field index: isRead");

  // Sparse indexes for optional reference fields
  
  // Related order queries
  db.system_notifications.createIndex(
    { relatedOrderId: 1 },
    { 
      name: "related_order_idx",
      sparse: true,
      background: true 
    }
  );
  print("✓ Created sparse index: relatedOrderId");

  // Related product queries
  db.system_notifications.createIndex(
    { relatedProductId: 1 },
    { 
      name: "related_product_idx",
      sparse: true,
      background: true 
    }
  );
  print("✓ Created sparse index: relatedProductId");

  // Related KYC queries
  db.system_notifications.createIndex(
    { relatedKycId: 1 },
    { 
      name: "related_kyc_idx",
      sparse: true,
      background: true 
    }
  );
  print("✓ Created sparse index: relatedKycId");

  // Related user queries
  db.system_notifications.createIndex(
    { relatedUserId: 1 },
    { 
      name: "related_user_idx",
      sparse: true,
      background: true 
    }
  );
  print("✓ Created sparse index: relatedUserId");

  // Additional performance indexes
  
  // Priority-based queries
  db.system_notifications.createIndex(
    { priority: 1, createdAt: -1 },
    { 
      name: "priority_created_idx",
      background: true 
    }
  );
  print("✓ Created compound index: priority + createdAt");

  // Read timestamp queries for analytics
  db.system_notifications.createIndex(
    { readAt: 1 },
    { 
      name: "read_at_idx",
      sparse: true,
      background: true 
    }
  );
  print("✓ Created sparse index: readAt");

  print("\n✅ All indexes created successfully!");
  
  // Display created indexes
  print("\n📋 Index Summary:");
  const indexes = db.system_notifications.getIndexes();
  indexes.forEach((index, i) => {
    print(`${i + 1}. ${index.name}: ${JSON.stringify(index.key)}`);
  });

} catch (error) {
  print(`❌ Error creating indexes: ${error.message}`);
  throw error;
}

// Validate index creation
print("\n🔍 Validating index performance...");

// Sample query performance tests
const sampleRecipientId = ObjectId();

// Test 1: Get notifications for recipient
const explain1 = db.system_notifications.find({
  recipientType: "client",
  recipientId: sampleRecipientId
}).sort({ createdAt: -1 }).limit(20).explain("executionStats");

print(`Query 1 - Get notifications: ${explain1.executionStats.executionTimeMillis}ms`);

// Test 2: Get unread count
const explain2 = db.system_notifications.find({
  recipientType: "client",
  recipientId: sampleRecipientId,
  isRead: false
}).count().explain("executionStats");

print(`Query 2 - Unread count: ${explain2.executionStats.executionTimeMillis}ms`);

print("\n✅ Index validation completed!");
print("\n📝 Migration completed successfully. The system_notifications collection is ready for production use.");