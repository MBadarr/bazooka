# Vendor Charging Flow - Exact Code Lines & API Calls

This document shows exactly where and how the subscription module charges vendors for recurring payments, including trial conversions and regular billing cycles.

## 🔄 **Complete Charging Flow Algorithm**

### **1. Trial Period End → First Payment**

#### **Trigger: Daily Cron Job at 2:00 AM UTC**
**File:** `src/subscriptions/jobs/trial-expiry-processor.job.ts`
**Line:** 20-46
```typescript
@Cron('0 2 * * *', {
  name: 'trial-expiration-processor',
  timeZone: 'UTC',
})
async handleTrialExpirations(): Promise<void> {
  this.logger.log('Starting trial expiration processor job');
  
  try {
    // THIS CALLS THE BILLING PROCESSOR
    const result = await this.billingProcessorService.processTrialExpirations();
    
    this.logger.log(
      `Trial expiration completed: ${result.convertedToPaid} converted, ${result.expired} expired`
    );
  } catch (error) {
    this.logger.error('Trial expiration processor job failed:', error);
  }
}
```

#### **Processing Logic**
**File:** `src/subscriptions/services/billing-processor.service.ts`
**Line:** 507-571
```typescript
async processTrialExpirations(): Promise<{
  processedTrials: number;
  convertedToPaid: number;
  expired: number;
  errors: Array<{ subscriptionId: string; error: string }>;
}> {
  this.logger.log('Processing trial expirations');

  const result = {
    processedTrials: 0,
    convertedToPaid: 0,
    expired: 0,
    errors: [],
  };

  // Find expired trials
  const now = new Date();
  const expiredTrials = await this.subscriptionModel
    .find({
      status: SubscriptionStatus.TRIALING,
      trial_ends_at: { $lte: now },
    })
    .populate('plan_id')
    .exec();

  result.processedTrials = expiredTrials.length;

  for (const subscription of expiredTrials) {
    try {
      // THIS IS WHERE THE ACTUAL CHARGING HAPPENS
      const conversionResult = await this.convertTrialToPaid(subscription);
      
      if (conversionResult.success) {
        result.convertedToPaid++;
      } else {
        result.expired++;
      }
    } catch (error) {
      result.errors.push({
        subscriptionId: (subscription._id as any).toString(),
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  return result;
}
```

#### **🚨 EXACT MYFATOORAH API CALL FOR TRIAL CONVERSION**
**File:** `src/subscriptions/services/billing-processor.service.ts`
**Line:** 576-650
```typescript
private async convertTrialToPaid(
  subscription: VendorSubscriptionDocument
): Promise<{ success: boolean; error?: string }> {
  try {
    const plan = subscription.plan_id as any;
    const amount = subscription.billing_cycle === BillingCycle.MONTHLY 
      ? plan.monthly_price 
      : plan.yearly_price;

    // 🔥 THIS IS THE EXACT LINE WHERE MYFATOORAH IS CALLED TO CHARGE VENDOR
    const paymentResult = await this.myFatoorahService.executePayment({
      amount,                                    // VENDOR SUBSCRIPTION AMOUNT
      currency: plan.currency,                   // KWD
      paymentMethodId: subscription.payment_method_id 
        ? parseInt(subscription.payment_method_id) 
        : 0,
      customerId: subscription.vendor_id,        // VENDOR ID
      metadata: {
        subscriptionId: (subscription._id as any).toString(),
        trialConversion: true,                   // MARKS AS TRIAL CONVERSION
        subscriptionType: 'trial_conversion',
      },
      userDefinedField: `TRIAL_CONVERT_${subscription._id as any}`,
    });

    if ((paymentResult as any).success) {
      // Calculate new billing period
      const now = new Date();
      let periodEnd: Date;

      if (subscription.billing_cycle === BillingCycle.MONTHLY) {
        periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
      } else {
        periodEnd = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
      }

      // Update subscription to active with next billing date
      await this.subscriptionModel.findByIdAndUpdate(subscription._id as any, {
        $set: {
          status: SubscriptionStatus.ACTIVE,
          current_period_start: now,
          current_period_end: periodEnd,
          next_billing_date: periodEnd,          // SETS NEXT BILLING DATE
          next_billing_amount: amount,           // SETS NEXT BILLING AMOUNT
        },
      });

      return { success: true };
    } else {
      // Payment failed, expire the subscription
      await this.subscriptionsService.updateSubscriptionStatus(
        (subscription._id as any).toString(),
        SubscriptionStatus.EXPIRED,
        'Trial conversion payment failed',
        'system'
      );

      return { success: false, error: 'Payment failed' };
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    // Expire subscription on error
    await this.subscriptionsService.updateSubscriptionStatus(
      (subscription._id as any).toString(),
      SubscriptionStatus.EXPIRED,
      `Trial conversion failed: ${errorMessage}`,
      'system'
    );

    return { success: false, error: errorMessage };
  }
}
```

### **2. Recurring Monthly/Yearly Billing**

#### **Trigger: Daily Cron Job at 3:00 AM UTC**
**File:** `src/subscriptions/jobs/billing-processor.job.ts`
**Line:** 15-40
```typescript
@Cron('0 3 * * *', {
  name: 'daily-billing-processor',
  timeZone: 'UTC',
})
async handleDailyBilling(): Promise<void> {
  this.logger.log('Starting daily billing processor job');

  try {
    // THIS PROCESSES ALL DUE SUBSCRIPTIONS
    const result = await this.billingProcessorService.processDailyBilling();

    this.logger.log(
      `Daily billing completed: ${result.successfulBillings}/${result.processedSubscriptions} successful`
    );
  } catch (error) {
    this.logger.error('Daily billing processor job failed:', error);
  }
}
```

#### **🚨 EXACT MYFATOORAH API CALL FOR RECURRING BILLING**
**File:** `src/subscriptions/services/billing-processor.service.ts`
**Line:** 240-290
```typescript
private async collectPaymentForInvoice(
  invoice: InvoiceDocument,
  subscription: VendorSubscriptionDocument,
  plan: SubscriptionPlanDocument
): Promise<any> {
  try {
    // 🔥 THIS IS THE EXACT LINE WHERE MYFATOORAH IS CALLED FOR RECURRING BILLING
    const paymentResult = await this.myFatoorahService.executePayment({
      amount: invoice.amount_total,              // SUBSCRIPTION AMOUNT (MONTHLY/YEARLY)
      currency: plan.currency,                   // KWD
      paymentMethodId: subscription.payment_method_id
        ? parseInt(subscription.payment_method_id)
        : 0,
      customerId: subscription.vendor_id,        // VENDOR ID
      metadata: {
        subscriptionId: (subscription._id as any).toString(),
        invoiceId: (invoice._id as any).toString(),
        billingPeriodStart: invoice.billing_period_start.toISOString(),
        billingPeriodEnd: invoice.billing_period_end.toISOString(),
        subscriptionType: 'recurring_billing',  // MARKS AS RECURRING BILLING
      },
      userDefinedField: `BILLING_${subscription._id as any}_${invoice.invoice_number}`,
    });

    // Update invoice with MyFatoorah details
    await this.invoicesService.updateInvoiceStatus(
      (invoice._id as any).toString(),
      InvoiceStatus.OPEN, // Will be updated to PAID when webhook is received
      {
        myfatoorahInvoiceId: paymentResult.invoiceId,
        myfatoorahPaymentId: paymentResult.paymentId,
      }
    );

    return {
      success: true,
      invoiceId: paymentResult.invoiceId,
      paymentId: paymentResult.paymentId,
      redirectUrl: paymentResult.redirectUrl,
    };
  } catch (error) {
    this.logger.error(
      `Payment collection failed for subscription ${subscription._id as any}:`,
      error
    );

    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
```

### **3. MyFatoorah Service - The Actual API Call**

#### **🚨 THE CORE MYFATOORAH API EXECUTION**
**File:** `src/payments/myfatoorah.service.ts`
**Line:** 835-950 (approximately)
```typescript
async executePayment(params: {
  amount: number;
  currency?: string;
  paymentMethodId?: number;
  customerName?: string;
  customerEmail?: string;
  customerMobile?: string;
  orderId?: string;
  customerId?: string;
  metadata?: Record<string, any>;
  // ... other params
}): Promise<{
  redirectUrl: string;
  invoiceId: string;
  paymentId?: string;
  payment: PaymentDocument;
}> {
  // ... validation and setup code ...

  try {
    // 🔥 THIS IS THE ACTUAL HTTP CALL TO MYFATOORAH API
    const primaryResult = await this.retryUtil.executeWithRetry(async () => {
      return await this.circuitBreaker.execute(async () => {
        // THIS MAKES THE HTTP POST REQUEST TO MYFATOORAH
        const res = await this.api.post('/v2/ExecutePayment', body);
        this.logger.debug(`ExecutePayment response: ${JSON.stringify(res.data)}`);
        return res.data;
      });
    }, `ExecutePayment for ${orderId || 'unknown order'}`);

    // ... response processing ...

    const data = effectiveResponseData?.Data || effectiveResponseData?.data || effectiveResponseData;
    const invoiceId = data?.InvoiceId?.toString?.() || data?.InvoiceId;
    const paymentUrl = data?.PaymentURL || data?.PaymentUrl || data?.paymentURL;
    const paymentId = data?.PaymentId || data?.PaymentID;

    // Create payment record in database
    const payment = await this.paymentModel.create({
      orderId: orderId && Types.ObjectId.isValid(String(orderId)) 
        ? new Types.ObjectId(String(orderId)) 
        : undefined,
      customerId: resolvedCustomerId ? new Types.ObjectId(resolvedCustomerId) : undefined,
      currency,
      amountCents: Math.round(amount * 100),
      invoiceId: invoiceId?.toString?.() || invoiceId,
      paymentId: paymentId?.toString?.() || paymentId,
      paymentMethodId: paymentMethodId || null,
      status: PaymentStatus.PENDING,
      // ... other fields ...
    });

    return { 
      redirectUrl: paymentUrl, 
      invoiceId, 
      paymentId, 
      payment 
    };
  } catch (e: any) {
    this.handleAxiosError(e, 'ExecutePayment failed');
  }
}
```

## 🔄 **Complete Algorithm Flow**

### **Step-by-Step Charging Process:**

1. **🕐 2:00 AM UTC Daily** - Trial Expiration Cron Job Runs
   - `TrialExpiryProcessorJob.handleTrialExpirations()` executes
   - Calls `BillingProcessorService.processTrialExpirations()`

2. **🔍 Find Expired Trials**
   - Query: `{ status: 'trialing', trial_ends_at: { $lte: now } }`
   - Gets all subscriptions where trial period has ended

3. **💳 For Each Expired Trial**
   - Calls `convertTrialToPaid(subscription)`
   - Calculates amount: `plan.monthly_price` or `plan.yearly_price`
   - **🚨 CHARGES VENDOR**: `myFatoorahService.executePayment()`

4. **🕒 3:00 AM UTC Daily** - Recurring Billing Cron Job Runs
   - `BillingProcessorJob.handleDailyBilling()` executes
   - Calls `BillingProcessorService.processDailyBilling()`

5. **🔍 Find Due Subscriptions**
   - Query: `{ status: 'active', next_billing_date: { $lte: now } }`
   - Gets all active subscriptions due for billing

6. **💳 For Each Due Subscription**
   - Creates invoice for billing period
   - Calls `collectPaymentForInvoice()`
   - **🚨 CHARGES VENDOR**: `myFatoorahService.executePayment()`

7. **🌐 MyFatoorah API Call**
   - HTTP POST to `https://api.myfatoorah.com/v2/ExecutePayment`
   - Payload includes vendor ID, amount, payment method
   - Returns checkout URL for payment completion

8. **✅ Payment Completion**
   - Vendor completes payment on MyFatoorah checkout page
   - MyFatoorah sends webhook to update payment status
   - Subscription status updated to ACTIVE
   - Next billing date calculated and set

## 📊 **Key Database Queries**

### **Find Expired Trials:**
```mongodb
db.vendor_subscriptions.find({
  status: "trialing",
  trial_ends_at: { $lte: new Date() }
})
```

### **Find Due Subscriptions:**
```mongodb
db.vendor_subscriptions.find({
  status: "active",
  next_billing_date: { $lte: new Date() },
  auto_renew: true
})
```

## 🔧 **Manual Triggers (For Testing)**

### **Manually Trigger Trial Conversions:**
```bash
# API Endpoint
POST /api/admin/invoices/billing/trigger-trial-expirations
Authorization: Bearer <admin_token>
```

### **Manually Trigger Daily Billing:**
```bash
# API Endpoint  
POST /api/admin/invoices/billing/trigger-daily-billing
Authorization: Bearer <admin_token>
```

## 🚨 **Critical Files Summary**

| File | Purpose | Key Method | Line |
|------|---------|------------|------|
| `trial-expiry-processor.job.ts` | Trial expiration cron | `handleTrialExpirations()` | 23 |
| `billing-processor.job.ts` | Daily billing cron | `handleDailyBilling()` | 15 |
| `billing-processor.service.ts` | Trial conversion | `convertTrialToPaid()` | 576 |
| `billing-processor.service.ts` | Recurring billing | `collectPaymentForInvoice()` | 240 |
| `myfatoorah.service.ts` | API execution | `executePayment()` | ~850 |

## 💰 **Payment Amounts**

### **Trial Conversion:**
- Monthly Plan: `plan.monthly_price` (e.g., 29.99 KWD)
- Yearly Plan: `plan.yearly_price` (e.g., 299.99 KWD)

### **Recurring Billing:**
- Same as trial conversion amounts
- Charged every month/year based on billing cycle

## 🔄 **Next Billing Date Calculation**

### **After Trial Conversion:**
```typescript
// Monthly
periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());

// Yearly  
periodEnd = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
```

### **After Recurring Payment:**
```typescript
// Set next billing date to end of current period
next_billing_date = current_period_end;
```

This is the complete flow of how vendors are charged for their subscriptions after trial periods end and for recurring payments!