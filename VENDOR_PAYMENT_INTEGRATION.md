# Vendor Payment Integration Guide

This guide shows how vendors access and complete payments after trial periods end or subscription renewals are due.

## 🔄 **Complete Payment Flow**

### **1. System Generates Payment (Backend)**
```
Trial Ends/Renewal Due → MyFatoorah API Call → Checkout URL Generated → Vendor Notified
```

### **2. Vendor Receives Notifications**
- **📧 Email**: Payment required with checkout link
- **📱 In-App**: Dashboard notification with payment button
- **📲 SMS**: Payment reminder with direct link (optional)

### **3. Vendor Accesses Payment**
Multiple ways for vendor to access payment:

#### **Option A: Direct Link from Notification**
- Vendor clicks link in email/SMS
- Redirects directly to MyFatoorah checkout page
- Vendor completes payment

#### **Option B: Vendor Dashboard**
- Vendor logs into dashboard
- Sees payment required banner/notification
- Clicks "Complete Payment" button
- Redirects to MyFatoorah checkout page

#### **Option C: API Integration**
- Frontend calls API to get pending payment
- Shows payment UI in vendor dashboard
- Redirects to checkout URL

## 📱 **Frontend Integration**

### **1. Check for Pending Payments**
```typescript
// API Call to check pending payment
const checkPendingPayment = async () => {
  try {
    const response = await fetch('/api/vendor/payment-dashboard/pending-payment', {
      headers: {
        'Authorization': `Bearer ${vendorToken}`,
        'Content-Type': 'application/json'
      }
    });

    if (response.ok) {
      const pendingPayment = await response.json();
      return pendingPayment.data;
    } else if (response.status === 404) {
      return null; // No pending payment
    }
  } catch (error) {
    console.error('Error checking pending payment:', error);
    return null;
  }
};

// Usage in React component
const [pendingPayment, setPendingPayment] = useState(null);

useEffect(() => {
  const checkPayment = async () => {
    const payment = await checkPendingPayment();
    setPendingPayment(payment);
  };
  
  checkPayment();
  // Check every 5 minutes
  const interval = setInterval(checkPayment, 5 * 60 * 1000);
  return () => clearInterval(interval);
}, []);
```

### **2. Display Payment Required Banner**
```jsx
// React Component for Payment Banner
const PaymentRequiredBanner = ({ pendingPayment }) => {
  if (!pendingPayment) return null;

  const handlePayNow = () => {
    // Redirect to MyFatoorah checkout
    window.location.href = pendingPayment.checkoutUrl;
  };

  return (
    <div className="payment-required-banner">
      <div className="banner-content">
        <h3>Payment Required</h3>
        <p>
          Your {pendingPayment.planName} subscription payment of{' '}
          {pendingPayment.amount} {pendingPayment.currency} is due.
        </p>
        <p>
          Payment Type: {pendingPayment.paymentType}
        </p>
        <p>
          Days Remaining: {pendingPayment.daysRemaining}
        </p>
      </div>
      <div className="banner-actions">
        <button onClick={handlePayNow} className="pay-now-btn">
          Pay Now
        </button>
      </div>
    </div>
  );
};
```

### **3. Payment Dashboard Page**
```jsx
// Complete Payment Dashboard Component
const PaymentDashboard = () => {
  const [pendingPayment, setPendingPayment] = useState(null);
  const [subscriptionStatus, setSubscriptionStatus] = useState(null);
  const [paymentHistory, setPaymentHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPaymentData = async () => {
      try {
        const [pending, status, history] = await Promise.all([
          fetch('/api/vendor/payment-dashboard/pending-payment').then(r => r.ok ? r.json() : null),
          fetch('/api/vendor/payment-dashboard/subscription-status').then(r => r.json()),
          fetch('/api/vendor/payment-dashboard/payment-history').then(r => r.json())
        ]);

        setPendingPayment(pending?.data);
        setSubscriptionStatus(status.data);
        setPaymentHistory(history.data);
      } catch (error) {
        console.error('Error fetching payment data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchPaymentData();
  }, []);

  const handleCompletePayment = async (subscriptionId) => {
    try {
      const response = await fetch(`/api/vendor/payment-dashboard/complete-payment/${subscriptionId}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${vendorToken}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const result = await response.json();
        // Redirect to MyFatoorah checkout
        window.location.href = result.data.checkoutUrl;
      }
    } catch (error) {
      console.error('Error getting checkout URL:', error);
    }
  };

  if (loading) return <div>Loading...</div>;

  return (
    <div className="payment-dashboard">
      <h1>Payment Dashboard</h1>
      
      {/* Pending Payment Section */}
      {pendingPayment && (
        <div className="pending-payment-section">
          <h2>Payment Required</h2>
          <div className="payment-card">
            <h3>{pendingPayment.planName} - {pendingPayment.paymentType}</h3>
            <p>Amount: {pendingPayment.amount} {pendingPayment.currency}</p>
            <p>Due Date: {new Date(pendingPayment.expiryDate).toLocaleDateString()}</p>
            <p>Days Remaining: {pendingPayment.daysRemaining}</p>
            <button 
              onClick={() => handleCompletePayment(pendingPayment.subscriptionId)}
              className="complete-payment-btn"
            >
              Complete Payment
            </button>
          </div>
        </div>
      )}

      {/* Subscription Status */}
      {subscriptionStatus && (
        <div className="subscription-status-section">
          <h2>Current Subscription</h2>
          <div className="status-card">
            <h3>{subscriptionStatus.planName}</h3>
            <p>Status: {subscriptionStatus.status}</p>
            <p>Billing Cycle: {subscriptionStatus.billingCycle}</p>
            <p>Next Billing: {new Date(subscriptionStatus.nextBillingDate).toLocaleDateString()}</p>
            <p>Next Amount: {subscriptionStatus.nextBillingAmount} KWD</p>
          </div>
        </div>
      )}

      {/* Payment History */}
      <div className="payment-history-section">
        <h2>Payment History</h2>
        <div className="history-list">
          {paymentHistory.map((payment, index) => (
            <div key={index} className="history-item">
              <h4>{payment.planName}</h4>
              <p>Amount: {payment.amount} {payment.currency}</p>
              <p>Status: {payment.status}</p>
              <p>Date: {new Date(payment.createdAt).toLocaleDateString()}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
```

## 🔔 **Notification Integration**

### **1. Email Template (HTML)**
```html
<!DOCTYPE html>
<html>
<head>
    <title>Payment Required - {{planName}} Subscription</title>
</head>
<body>
    <div style="max-width: 600px; margin: 0 auto; font-family: Arial, sans-serif;">
        <h1>Payment Required</h1>
        
        <p>Dear Vendor,</p>
        
        <p>Your <strong>{{planName}}</strong> subscription payment is due.</p>
        
        <div style="background: #f5f5f5; padding: 20px; margin: 20px 0;">
            <h3>Payment Details</h3>
            <p><strong>Plan:</strong> {{planName}}</p>
            <p><strong>Amount:</strong> {{amount}} {{currency}}</p>
            <p><strong>Type:</strong> {{paymentType}}</p>
            <p><strong>Due Date:</strong> {{expiryDate}}</p>
        </div>
        
        <div style="text-align: center; margin: 30px 0;">
            <a href="{{checkoutUrl}}" 
               style="background: #007bff; color: white; padding: 15px 30px; 
                      text-decoration: none; border-radius: 5px; display: inline-block;">
                Complete Payment Now
            </a>
        </div>
        
        <p>If you have any questions, please contact our support team.</p>
        
        <p>Best regards,<br>Buzoku Team</p>
    </div>
</body>
</html>
```

### **2. In-App Notification**
```typescript
// Notification Service Integration
const sendInAppNotification = async (vendorId: string, paymentData: any) => {
  const notification = {
    userId: vendorId,
    type: 'payment_required',
    title: 'Payment Required',
    message: `Your ${paymentData.planName} subscription payment of ${paymentData.amount} ${paymentData.currency} is due.`,
    data: {
      subscriptionId: paymentData.subscriptionId,
      checkoutUrl: paymentData.checkoutUrl,
      amount: paymentData.amount,
      currency: paymentData.currency,
      paymentType: paymentData.paymentType,
    },
    priority: 'high',
    actions: [
      {
        label: 'Pay Now',
        action: 'redirect',
        url: paymentData.checkoutUrl
      },
      {
        label: 'View Details',
        action: 'navigate',
        route: '/payment-dashboard'
      }
    ]
  };

  // Send to notification service
  await notificationService.send(notification);
};
```

## 🔄 **Payment Completion Flow**

### **1. Vendor Clicks Payment Link**
```
Email/SMS/Dashboard → MyFatoorah Checkout Page → Vendor Enters Payment Details → Payment Processed
```

### **2. MyFatoorah Processes Payment**
```
Payment Success/Failure → MyFatoorah Webhook → Backend Updates Subscription → Vendor Notified
```

### **3. Backend Updates (Automatic)**
```typescript
// Webhook Handler (Automatic)
// When payment is successful:
{
  status: 'active',                    // Subscription reactivated
  pending_payment_url: null,          // Checkout URL cleared
  pending_payment_invoice_id: null,   // Invoice ID cleared
  pending_payment_created_at: null,   // Creation date cleared
  current_period_start: new Date(),   // New billing period starts
  current_period_end: nextMonth,      // New billing period ends
  next_billing_date: nextMonth,       // Next billing date set
  failed_payment_count: 0             // Reset failed attempts
}
```

## 📱 **Mobile App Integration**

### **1. Push Notifications**
```typescript
// Push notification when payment is required
const sendPushNotification = {
  title: 'Payment Required',
  body: `Your ${planName} subscription payment is due`,
  data: {
    type: 'payment_required',
    checkoutUrl: checkoutUrl,
    subscriptionId: subscriptionId
  },
  actions: [
    { title: 'Pay Now', action: 'open_checkout' },
    { title: 'View Details', action: 'open_dashboard' }
  ]
};
```

### **2. Deep Linking**
```typescript
// Handle deep links to payment
const handleDeepLink = (url: string) => {
  if (url.includes('/payment/')) {
    const subscriptionId = extractSubscriptionId(url);
    navigateToPaymentScreen(subscriptionId);
  }
};
```

## 🚨 **Error Handling**

### **1. Expired Payment Links**
```typescript
// Check if payment link has expired
const checkPaymentExpiry = (createdAt: Date) => {
  const expiryDate = new Date(createdAt.getTime() + 7 * 24 * 60 * 60 * 1000);
  return new Date() > expiryDate;
};

// Handle expired payments
if (checkPaymentExpiry(pendingPayment.createdAt)) {
  // Show contact support message
  showExpiredPaymentMessage();
}
```

### **2. Payment Failures**
```typescript
// Handle payment failures
const handlePaymentFailure = (subscription) => {
  // Show retry options
  // Contact support
  // Update payment method
};
```

## 📊 **Analytics & Monitoring**

### **1. Track Payment Completion Rates**
```typescript
// Track when vendors click payment links
analytics.track('payment_link_clicked', {
  subscriptionId,
  paymentType,
  source: 'email|sms|dashboard'
});

// Track payment completions
analytics.track('payment_completed', {
  subscriptionId,
  amount,
  paymentMethod
});
```

### **2. Monitor Payment Abandonment**
```typescript
// Track payment abandonment
analytics.track('payment_abandoned', {
  subscriptionId,
  timeSpent,
  exitPoint
});
```

This complete integration ensures vendors can easily access and complete their subscription payments through multiple channels!