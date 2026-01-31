// Test the enum fix
const NotificationPriority = {
  LOW: 1,
  NORMAL: 2,
  HIGH: 3,
  URGENT: 4,
};

// Test what the schema will now use
const enumValues = [NotificationPriority.LOW, NotificationPriority.NORMAL, NotificationPriority.HIGH, NotificationPriority.URGENT];
console.log('Schema enum values:', enumValues);
console.log('All values are numbers:', enumValues.every(v => typeof v === 'number'));

// Test what Object.values would have given us (the problematic version)
console.log('Object.values would give:', Object.values(NotificationPriority));
console.log('Object.values includes strings:', Object.values(NotificationPriority).some(v => typeof v === 'string'));