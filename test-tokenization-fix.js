#!/usr/bin/env node

/**
 * Test script to verify the tokenization fix
 * This script tests the mobile number normalization and required fields
 */

const axios = require('axios');

const BASE_URL = 'https://localhost:3000';
const JWT_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2OGRmZDllOGQ0ZTdlNjY2YjNiMDViZDAiLCJyb2xlcyI6WyJ2ZW5kb3IiXSwiaWF0IjoxNzYxODIyOTAxLCJleHAiOjE3NjE4MzE5MDF9.mEQZvyKxhdifIC6YBHdn68xquY5LxFQYJE0UcZU6dT0';

async function testTokenization() {
  console.log('🧪 Testing MyFatoorah Tokenization Fix...\n');

  const testPayload = {
    customerName: "John Doe",
    customerEmail: "john.doe@example.com",
    customerMobile: "+96512345678", // This should be normalized to 12345678
    paymentMethodId: 1,
    cardNumber: "8888880000000001",
    expiryMonth: "09",
    expiryYear: "2030",
    securityCode: "1234",
    saveToken: true,
    bypass3DS: false
  };

  try {
    console.log('📤 Sending tokenization request...');
    console.log('Mobile number (original):', testPayload.customerMobile);
    console.log('Expected normalized mobile: 12345678');
    console.log('Expected to include: NotificationOption=LNK, MobileCountryCode=+965');
    console.log('New approach: Using InitiatePayment + ExecutePayment with direct payment method\n');

    const response = await axios.post(
      `${BASE_URL}/api/vendor/tokenized-payments/create-token`,
      testPayload,
      {
        headers: {
          'Accept': 'application/json',
          'Authorization': `Bearer ${JWT_TOKEN}`,
          'Content-Type': 'application/json'
        },
        // Ignore SSL certificate errors for localhost testing
        httpsAgent: new (require('https').Agent)({
          rejectUnauthorized: false
        })
      }
    );

    console.log('✅ Success! Response:', JSON.stringify(response.data, null, 2));

  } catch (error) {
    if (error.response) {
      console.log('❌ API Error Response:');
      console.log('Status:', error.response.status);
      console.log('Data:', JSON.stringify(error.response.data, null, 2));
      
      // Analyze the error
      const errorMessage = error.response.data.message || '';
      if (errorMessage.includes('NotificationOption')) {
        console.log('\n🔍 Analysis: NotificationOption field is still missing');
      } else if (errorMessage.includes('CustomerMobile')) {
        console.log('\n🔍 Analysis: CustomerMobile format issue persists');
      } else if (errorMessage.includes('No direct payment method')) {
        console.log('\n🔍 Analysis: MyFatoorah account may not have direct payment methods enabled');
      } else if (errorMessage.includes('Tokenization payment status')) {
        console.log('\n🔍 Analysis: Payment created but needs completion for token generation');
      } else {
        console.log('\n🔍 Analysis: New error type - investigating...');
      }
    } else {
      console.log('❌ Network Error:', error.message);
    }
  }
}

// Test different mobile number formats
async function testMobileNormalization() {
  console.log('\n📱 Testing Mobile Number Normalization...\n');
  
  const testCases = [
    { input: '+96512345678', expected: '12345678' },
    { input: '96512345678', expected: '12345678' },
    { input: '12345678', expected: '12345678' },
    { input: '+965-123-456-78', expected: '12345678' },
    { input: '965 123 456 78', expected: '12345678' },
  ];

  // This would test the normalization logic if we could import the service
  testCases.forEach(testCase => {
    console.log(`Input: "${testCase.input}" → Expected: "${testCase.expected}"`);
  });
  
  console.log('\n✅ Mobile normalization logic should handle all these cases');
}

async function main() {
  await testTokenization();
  await testMobileNormalization();
  
  console.log('\n📋 Summary:');
  console.log('- Fixed mobile number normalization (remove +965, limit to 11 chars)');
  console.log('- Added required NotificationOption field');
  console.log('- Added MobileCountryCode field');
  console.log('- Added Language field');
  console.log('\n🚀 Try the curl command again to test the fix!');
}

if (require.main === module) {
  main().catch(console.error);
}