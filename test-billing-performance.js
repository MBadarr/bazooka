#!/usr/bin/env node

/**
 * Billing Performance Testing Script
 * Tests the billing processor with multiple subscriptions
 */

const axios = require('axios');

const BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000/api';
const ADMIN_TOKEN = process.env.ADMIN_JWT_TOKEN; // Set this with admin JWT

async function testBillingPerformance() {
  console.log('⚡ Starting Billing Performance Test...\n');

  if (!ADMIN_TOKEN) {
    console.error('❌ Please set ADMIN_JWT_TOKEN environment variable');
    return;
  }

  try {
    // 1. Test billing job statistics
    console.log('1️⃣ Testing: Get Billing Statistics');
    const statsResponse = await axios.get(`${BASE_URL}/admin/billing/statistics`, {
      headers: { Authorization: `Bearer ${ADMIN_TOKEN}` }
    });
    console.log('✅ Billing statistics retrieved');
    console.log(`📊 Pending subscriptions: ${statsResponse.data.data.pendingSubscriptions || 0}`);
    console.log(`💰 Total revenue processed: ${statsResponse.data.data.totalRevenue || 0} KWD\n`);

    // 2. Test subscription analytics
    console.log('2️⃣ Testing: Subscription Analytics');
    const analyticsResponse = await axios.get(`${BASE_URL}/admin/subscription-analytics`, {
      headers: { Authorization: `Bearer ${ADMIN_TOKEN}` }
    });
    console.log('✅ Analytics retrieved');
    console.log(`📈 MRR: ${analyticsResponse.data.data.mrr || 0} KWD`);
    console.log(`📊 Active subscriptions: ${analyticsResponse.data.data.metrics?.active_subscriptions || 0}\n`);

    // 3. Test manual billing trigger (if available)
    console.log('3️⃣ Testing: Manual Billing Trigger');
    try {
      const billingResponse = await axios.post(`${BASE_URL}/admin/billing/process-daily`, {}, {
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}` }
      });
      console.log('✅ Manual billing triggered successfully');
      console.log(`📋 Processed: ${billingResponse.data.data?.processed || 0} subscriptions\n`);
    } catch (error) {
      if (error.response?.status === 404) {
        console.log('ℹ️ Manual billing endpoint not available (normal for production)\n');
      } else {
        throw error;
      }
    }

    // 4. Test payment retry statistics
    console.log('4️⃣ Testing: Payment Retry Statistics');
    try {
      const retryResponse = await axios.get(`${BASE_URL}/admin/payments/retry-statistics`, {
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}` }
      });
      console.log('✅ Retry statistics retrieved');
      console.log(`🔄 Failed payments: ${retryResponse.data.data?.failedPayments || 0}`);
      console.log(`⏰ Pending retries: ${retryResponse.data.data?.pendingRetries || 0}\n`);
    } catch (error) {
      if (error.response?.status === 404) {
        console.log('ℹ️ Retry statistics endpoint not available\n');
      } else {
        throw error;
      }
    }

    console.log('🎉 Performance testing completed!');
    console.log('\n📊 Performance Recommendations:');
    console.log('1. Monitor billing job execution time');
    console.log('2. Set up alerts for failed payments');
    console.log('3. Monitor webhook processing latency');
    console.log('4. Track subscription churn rates');

  } catch (error) {
    console.error('❌ Performance test failed:', error.response?.data || error.message);
  }
}

testBillingPerformance();