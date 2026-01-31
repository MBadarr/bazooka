# MyFatoorah Integration Guide

## Overview

This guide explains how to integrate the Subscription Management System with MyFatoorah payment gateway for processing subscription payments in Kuwait.

## Prerequisites

1. MyFatoorah merchant account
2. API credentials (API Key and Webhook Secret)
3. Configured webhook endpoints

## Configuration

### Environment Variables

Add the following variables to your `.env` file:

```bash
# MyFatoorah Configuration
MYFATOORAH_API_BASE_URL=https://apitest.myfatoorah.com  # Use https://api.myfatoorah.com for production
MYFATOORAH_API_KEY=your_api_key_here
MYFATOORAH_WEBHOOK_SECRET=your_webhook_secret_here

# Callback URLs (optional - defaults to PUBLIC_URL + path)
MYFATOORAH_CALLBACK_URL=https://yourdomain.com/api/payments/callback
MYFATOORAH_ERROR_URL=https://yourdomain.com/api/payments/error

# Frontend Redirects (optional)
PAYMENT_SUCCESS_REDIRECT=https://yourdomain.com/dashboard/subscription/success
PAYMENT_ERROR_REDIRECT=https://yourdomain.com/dashboard/subscription/error
```

### Webhook Configuration

Configure the following webhook URL in your MyFatoorah dashboard:

```
https://yourdomain.com/api/subscriptions/webhooks/myfatoorah
```

**Important:** Ensure your webhook endpoint is publicly accessible and uses HTTPS in production.

## Payment Flow

### 1. Subscription Creation

When a vendor creates a subscription, the system:

1. Creates a subscription record with `incomplete` status
2. Generates a MyFatoorah payment session
3. Returns the payment URL to the frontend
4. Redirects vendor to MyFatoorah payment page

```javascript
// Example API call
const response = await fetch('/api/vendor/subscriptions', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer ' + token,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    planId: 'plan_123',
    paymentMethodId: 'pm_456' // optional for saved payment methods
  })
});

const { data } = await response.json();
// Redirect to data.paymentUrl
window.location.href = data.paymentUrl;
```

### 2. Payment Processing

MyFatoorah processes the payment and sends a webhook notification to your system.

### 3. Webhook Handling

The webhook handler:

1. Verifies the webhook signature
2. Updates subscription status based on payment result
3. Sends confirmation emails
4. Triggers any necessary background jobs

## API Integration Details

### Payment Session Creation

```javascript
// Internal service method
async createPaymentSession(subscriptionId: string, amount: number, currency: string) {
  const paymentData = {
    CustomerName: vendor.name,
    CustomerEmail: vendor.email,
    CustomerMobile: vendor.phone,
    InvoiceValue: amount,
    CurrencyIso: currency,
    CallBackUrl: `${process.env.PUBLIC_URL}/api/payments/callback`,
    ErrorUrl: `${process.env.PUBLIC_URL}/api/payments/error`,
    Language: 'en', // or 'ar' for Arabic
    CustomerReference: subscriptionId,
    UserDefinedField: JSON.stringify({
      type: 'subscription',
      subscriptionId: subscriptionId
    })
  };

  const response = await this.httpService.post(
    `${this.apiBaseUrl}/v2/SendPayment`,
    paymentData,
    {
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json'
      }
    }
  );

  return response.data;
}
```

### Webhook Verification

```javascript
// Webhook signature verification
verifyWebhookSignature(payload: string, signature: string): boolean {
  const expectedSignature = crypto
    .createHmac('sha256', this.webhookSecret)
    .update(payload)
    .digest('hex');
  
  return crypto.timingSafeEqual(
    Buffer.from(signature, 'hex'),
    Buffer.from(expectedSignature, 'hex')
  );
}
```

## Webhook Events

### Payment Success

```json
{
  "EventType": 1,
  "Event": "TransactionStatusChanged",
  "DateTime": "2024-01-15T10:30:00Z",
  "Data": {
    "InvoiceId": 12345,
    "InvoiceStatus": "Paid",
    "InvoiceReference": "subscription_123",
    "CustomerReference": "subscription_123",
    "TransactionId": "txn_789",
    "PaymentId": "pay_456",
    "AuthorizationId": "auth_321",
    "TransactionStatus": "Succss",
    "InvoiceValue": 29.99,
    "PaidCurrency": "KWD",
    "PaidCurrencyValue": 29.99
  }
}
```

### Payment Failure

```json
{
  "EventType": 1,
  "Event": "TransactionStatusChanged",
  "DateTime": "2024-01-15T10:30:00Z",
  "Data": {
    "InvoiceId": 12345,
    "InvoiceStatus": "Failed",
    "InvoiceReference": "subscription_123",
    "CustomerReference": "subscription_123",
    "TransactionId": "txn_789",
    "TransactionStatus": "Failed",
    "InvoiceValue": 29.99,
    "FailureReason": "Insufficient funds"
  }
}
```

## Error Handling

### Common Error Scenarios

1. **Invalid API Key**
   - Check your API key configuration
   - Ensure you're using the correct environment (test/production)

2. **Webhook Signature Mismatch**
   - Verify webhook secret configuration
   - Check that the raw request body is used for signature verification

3. **Payment Declined**
   - Handle gracefully in your application
   - Provide clear error messages to users
   - Implement retry mechanisms for temporary failures

4. **Network Timeouts**
   - Implement proper timeout handling
   - Use exponential backoff for retries
   - Log errors for monitoring

### Error Response Format

```json
{
  "IsSuccess": false,
  "Message": "Error description",
  "ValidationErrors": [
    {
      "Name": "field_name",
      "Error": "Field error description"
    }
  ],
  "Data": null
}
```

## Testing

### Test Environment

Use the sandbox environment for testing:

```bash
MYFATOORAH_API_BASE_URL=https://apitest.myfatoorah.com
```

### Test Cards

MyFatoorah provides test card numbers for different scenarios:

- **Successful Payment:** 4005550000000001
- **Declined Payment:** 4000000000000002
- **Insufficient Funds:** 4000000000000119

### Webhook Testing

Use tools like ngrok to expose your local development server for webhook testing:

```bash
# Install ngrok
npm install -g ngrok

# Expose local server
ngrok http 3000

# Use the ngrok URL for webhook configuration
# https://abc123.ngrok.io/api/subscriptions/webhooks/myfatoorah
```

## Security Best Practices

1. **Always verify webhook signatures** to ensure requests are from MyFatoorah
2. **Use HTTPS** for all webhook endpoints in production
3. **Store API keys securely** using environment variables
4. **Implement rate limiting** on webhook endpoints
5. **Log all payment transactions** for audit purposes
6. **Handle sensitive data carefully** - never log full payment details

## Monitoring and Logging

### Key Metrics to Monitor

- Payment success/failure rates
- Webhook delivery success
- API response times
- Error rates by type

### Logging Best Practices

```javascript
// Example logging structure
logger.info('Payment session created', {
  subscriptionId,
  vendorId,
  amount,
  currency,
  invoiceId: response.Data.InvoiceId
});

logger.error('Payment failed', {
  subscriptionId,
  vendorId,
  error: response.Message,
  invoiceId: response.Data?.InvoiceId
});
```

## Troubleshooting

### Common Issues

1. **Webhook not received**
   - Check webhook URL configuration in MyFatoorah dashboard
   - Verify endpoint is publicly accessible
   - Check server logs for incoming requests

2. **Payment stuck in pending**
   - Check MyFatoorah dashboard for payment status
   - Verify webhook processing is working correctly
   - Check for any errors in webhook handler

3. **Signature verification fails**
   - Ensure webhook secret is correct
   - Verify raw request body is used for signature calculation
   - Check for any middleware that might modify the request body

### Debug Mode

Enable debug logging for detailed information:

```bash
# Add to .env
LOG_LEVEL=debug
MYFATOORAH_DEBUG=true
```

## Support

For MyFatoorah-specific issues:
- Documentation: https://myfatoorah.readme.io/
- Support: support@myfatoorah.com

For integration issues with this system:
- Check the application logs
- Review webhook delivery logs in MyFatoorah dashboard
- Contact your development team