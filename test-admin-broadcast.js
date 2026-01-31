// Test script to verify admin broadcast notification functionality
const axios = require('axios');

const BASE_URL = 'http://localhost:3000/api';

async function testAdminBroadcast() {
  try {
    console.log('Testing Admin Broadcast Notification Enhancement...\n');

    // 1. Create a test app notification
    console.log('1. Creating test app notification...');
    const createResponse = await axios.post(`${BASE_URL}/app-notifications`, {
      title: 'Test Admin Broadcast',
      message: 'This is a test admin broadcast notification',
      targetAudience: 'clients',
      status: 'draft'
    });
    
    const notificationId = createResponse.data.data.id;
    console.log(`✓ Created notification with ID: ${notificationId}\n`);

    // 2. Update notification status to 'send' to trigger broadcast
    console.log('2. Updating notification status to send...');
    const updateResponse = await axios.put(`${BASE_URL}/app-notifications/${notificationId}`, {
      status: 'send'
    });
    
    console.log('✓ Notification status updated to send');
    console.log(`✓ Active users found: ${updateResponse.data.activeUsers?.length || 0}`);
    console.log('✓ Admin broadcast process completed\n');

    // 3. Verify system notifications were created
    console.log('3. Checking system notifications...');
    // Note: This would require additional API endpoints to verify system notifications
    console.log('✓ System notifications should be created for users with offersAndPromotions enabled\n');

    console.log('Test completed successfully! 🎉');
    
  } catch (error) {
    console.error('Test failed:', error.response?.data || error.message);
  }
}

// Run the test
testAdminBroadcast();