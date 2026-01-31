#!/usr/bin/env node

/**
 * Manual Payment Flow Testing Script
 * Tests the complete subscription payment flow
 */

const axios = require('axios');

const BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000/api';
const VENDOR_TOKEN = process.env.VENDOR_JWT_TOKEN; // Set this with a valid vendor JWT

async function testPaymentFlow() {
  console.log('🧪 Starting Payment Flow Test...\n');

  try {
    // 1. Test getting available plans
    console.log('1️⃣ Testing: Get Available Plans');
    const plansResponse = await axios.get(`${BASE_URL}/vendor/subscriptions/plans`, {
      headers: { Authorization: `Bearer ${VENDOR_TOKEN}` }
    });
    console.log(`✅ Found ${plansResponse.data.data.length} plans`);
    const basicPlan = plansResponse.data.data.find(p => p.plan_type === 'Basic');
    
    if (!basicPlan) {
      throw new Error('Basic plan not found');
    }
    console.log(`📋 Using plan: ${basicPlan.name_en} (${basicPlan._id})\n`);

    // 2. Test creating payment method
    console.log('2️⃣ Testing: Create Payment Method');
    const paymentMethodData = {
      type: 'CREDIT_CARD',
      myfatoorah_payment_method_id: '2', // Visa/Mastercard in sandbox
      is_default: true,
      card_details: {
        last_four: '1234',
        brand: 'visa',
        exp_month: 12,
        exp_year: 2025,
        holder_name: 'Test User'
      },
      billing_address: {
        street: 'Test Street',
        city: 'Kuwait City',
        country: 'KW',
        postal_code: '12345'
      }
    };

    const paymentMethodResponse = await axios.post(
      `${BASE_URL}/vendor/payment-methods`,
      paymentMethodData,
      { headers: { Authorization: `Bearer ${VENDOR_TOKEN}` } }
    );
    console.log(`✅ Payment method created: ${paymentMethodResponse.data.data.id}`);
    const paymentMethodId = paymentMethodResponse.data.data.myfatoorah_payment_method_id;
    console.log(`💳 Payment Method ID: ${paymentMethodId}\n`);

    // 3. Test subscription creation
    console.log('3️⃣ Testing: Create Subscription');
    const subscriptionData = {
      planId: basicPlan._id,
      billingCycle: 'monthly',
      autoRenew: true,
      paymentMethodId: parseInt(paymentMethodId),
      customerInfo: {
        name: 'Test Vendor',
        email: 'test@example.com',
        mobile: '+96512345678'
      }
    };

    const subscriptionResponse = await axios.post(
      `${BASE_URL}/vendor/subscriptions/checkout`,
      subscriptionData,
      { headers: { Authorization: `Bearer ${VENDOR_TOKEN}` } }
    );
    
    console.log(`✅ Subscription created: ${subscriptionResponse.data.data.subscription.id}`);
    console.log(`🔗 Checkout URL: ${subscriptionResponse.data.data.checkoutUrl}`);
    console.log(`📄 Invoice ID: ${subscriptionResponse.data.data.invoiceId}\n`);

    // 4. Test getting current subscription
    console.log('4️⃣ Testing: Get Current Subscription');
    const currentSubResponse = await axios.get(`${BASE_URL}/vendor/subscriptions`, {
      headers: { Authorization: `Bearer ${VENDOR_TOKEN}` }
    });
    console.log(`✅ Current subscription status: ${currentSubResponse.data.data.status}`);
    console.log(`💰 Next billing amount: ${currentSubResponse.data.data.next_billing_amount} KWD\n`);

    // 5. Test payment status check
    console.log('5️⃣ Testing: Payment Status Check');
    const paymentStatusResponse = await axios.get(
      `${BASE_URL}/vendor/payment-methods/status/payment?invoiceId=${subscriptionResponse.data.data.invoiceId}`,
      { headers: { Authorization: `Bearer ${VENDOR_TOKEN}` } }
    );
    console.log(`✅ Payment status retrieved`);
    console.log(`📊 Invoice Status: ${paymentStatusResponse.data.data?.Data?.InvoiceStatus || 'Unknown'}\n`);

    console.log('🎉 All tests completed successfully!');
    console.log('\n📝 Next Steps:');
    console.log('1. Visit the checkout URL to complete payment');
    console.log('2. Test webhook endpoints with MyFatoorah sandbox');
    console.log('3. Test subscription upgrades/downgrades');
    console.log('4. Test payment retries and failures');

  } catch (error) {
    console.error('❌ Test failed:', error.response?.data || error.message);
    process.exit(1);
  }
}

// Run tests if VENDOR_TOKEN is provided
if (!VENDOR_TOKEN) {
  console.error('❌ Please set VENDOR_JWT_TOKEN environment variable');
  console.log('💡 Get token by logging in as a vendor through /api/auth/login');
  process.exit(1);
}

testPaymentFlow();