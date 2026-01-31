#!/usr/bin/env node

/**
 * Webhook Testing Script
 * Tests webhook endpoints with sample MyFatoorah payloads
 */

const axios = require('axios');
const crypto = require('crypto');

const BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000/api';
const WEBHOOK_SECRET = process.env.MYFATOORAH_WEBHOOK_SECRET || 'test-secret';

function generateSignature(payload, secret) {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

async function testWebhookEndpoints() {
  console.log('🔗 Starting Webhook Testing...\n');

  // Sample payment success webhook payload
  const paymentSuccessPayload = {
    Data: {
      InvoiceId: 'test-invoice-123',
      InvoiceStatus: 'Paid',
      InvoiceValue: 29.99,
      InvoiceDisplayValue: '29.99 KWD',
      CustomerReference: 'vendor-id-123',
      InvoiceReference: 'SUB-2024-001',
      CreatedDate: new Date().toISOString(),
      ExpiryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      InvoiceTransactions: [
        {
          PaymentId: 'pay-123456',
          PaymentGateway: 2,
          TransactionStatus: 'Success',
          TransactionValue: 29.99,
          Currency: 'KWD',
          TransactionDate: new Date().toISOString()
        }
      ]
    }
  };

  // Sample payment failure webhook payload
  const paymentFailurePayload = {
    Data: {
      InvoiceId: 'test-invoice-124',
      InvoiceStatus: 'Failed',
      InvoiceValue: 29.99,
      InvoiceDisplayValue: '29.99 KWD',
      CustomerReference: 'vendor-id-124',
      InvoiceReference: 'SUB-2024-002',
      CreatedDate: new Date().toISOString(),
      ExpiryDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      InvoiceTransactions: [
        {
          PaymentId: 'pay-123457',
          PaymentGateway: 2,
          TransactionStatus: 'Failed',
          TransactionValue: 29.99,
          Currency: 'KWD',
          TransactionDate: new Date().toISOString(),
          Error: 'Insufficient funds'
        }
      ]
    }
  };

  const testCases = [
    {
      name: 'Payment Success Webhook',
      endpoint: '/webhooks/subscriptions/myfatoorah/payment-status',
      payload: paymentSuccessPayload,
      eventType: 'payment.success'
    },
    {
      name: 'Payment Failure Webhook',
      endpoint: '/webhooks/subscriptions/myfatoorah/payment-status',
      payload: paymentFailurePayload,
      eventType: 'payment.failed'
    },
    {
      name: 'Test Webhook (Development)',
      endpoint: '/webhooks/subscriptions/test',
      payload: {
        eventType: 'test',
        providerEventId: 'test-event-123',
        payload: { test: true }
      },
      eventType: 'test'
    }
  ];

  for (const testCase of testCases) {
    try {
      console.log(`🧪 Testing: ${testCase.name}`);
      
      const payloadString = JSON.stringify(testCase.payload);
      const signature = generateSignature(payloadString, WEBHOOK_SECRET);
      
      const headers = {
        'Content-Type': 'application/json',
        'x-myfatoorah-signature': signature,
        'x-myfatoorah-eventid': `event-${Date.now()}`,
        'x-myfatoorah-eventtype': testCase.eventType
      };

      const response = await axios.post(
        `${BASE_URL}${testCase.endpoint}`,
        testCase.payload,
        { headers }
      );

      console.log(`✅ ${testCase.name}: ${response.status} - ${response.data.message}`);
      console.log(`📝 Event Key: ${response.data.eventKey}\n`);

    } catch (error) {
      console.error(`❌ ${testCase.name} failed:`, error.response?.data || error.message);
      console.log('');
    }
  }

  console.log('🎯 Webhook testing completed!');
  console.log('\n📋 Additional webhook tests to perform:');
  console.log('1. Test with invalid signatures');
  console.log('2. Test duplicate webhook events');
  console.log('3. Test webhook rate limiting');
  console.log('4. Test webhook with missing headers');
}

testWebhookEndpoints();