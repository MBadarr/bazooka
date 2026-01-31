#!/usr/bin/env ts-node

/**
 * Subscription System Integration Test Script
 * 
 * This script tests the complete subscription system flow
 * 
 * Usage:
 * npm run test:subscription-system
 * 
 * Or directly:
 * ts-node scripts/test-subscription-system.ts
 */

import axios from 'axios';

const BASE_URL = 'http://localhost:3000';
const TEST_ADMIN_EMAIL = 'admin@buzoku.com';
const TEST_ADMIN_PASSWORD = 'admin123';
const TEST_VENDOR_EMAIL = 'vendor@buzoku.com';
const TEST_VENDOR_PASSWORD = 'vendor123';

interface TestResult {
  name: string;
  success: boolean;
  message: string;
  data?: any;
}

class SubscriptionSystemTester {
  private adminToken: string = '';
  private vendorToken: string = '';
  private results: TestResult[] = [];
  private planIds: { basic: string; premium: string; enterprise: string } = {
    basic: '',
    premium: '',
    enterprise: '',
  };

  async runAllTests(): Promise<void> {
    console.log('🚀 Starting Subscription System Integration Tests...\n');

    try {
      // Phase 1: Setup and Authentication
      await this.testServerHealth();
      await this.testAdminLogin();
      await this.testVendorLogin();

      // Phase 2: Admin Tests
      await this.testGetSubscriptionPlans();
      await this.testCreateCustomPlan();
      await this.testGetSubscriptionAnalytics();

      // Phase 3: Vendor Tests
      await this.testVendorViewPlans();
      await this.testVendorCheckCurrentSubscription();
      await this.testVendorCreateSubscription();
      await this.testVendorCheckFeatures();
      await this.testVendorCheckProductLimit();

      // Phase 4: Feature Access Tests
      await this.testFeatureAccessChecks();

      // Phase 5: Plan Management Tests
      await this.testPlanUpgrade();

      // Display Results
      this.displayResults();

    } catch (error) {
      console.error('❌ Test suite failed:', error);
      process.exit(1);
    }
  }

  private async testServerHealth(): Promise<void> {
    try {
      const response = await axios.get(`${BASE_URL}/health`);
      this.addResult('Server Health Check', true, 'Server is running', response.data);
    } catch (error) {
      this.addResult('Server Health Check', false, 'Server is not responding');
      throw error;
    }
  }

  private async testAdminLogin(): Promise<void> {
    try {
      const response = await axios.post(`${BASE_URL}/api/auth/login`, {
        email: TEST_ADMIN_EMAIL,
        password: TEST_ADMIN_PASSWORD,
      });

      if (response.data.access_token) {
        this.adminToken = response.data.access_token;
        this.addResult('Admin Login', true, 'Admin authenticated successfully');
      } else {
        this.addResult('Admin Login', false, 'No access token received');
      }
    } catch (error: any) {
      this.addResult('Admin Login', false, `Login failed: ${error.response?.data?.message || error.message}`);
    }
  }

  private async testVendorLogin(): Promise<void> {
    try {
      const response = await axios.post(`${BASE_URL}/api/auth/login`, {
        email: TEST_VENDOR_EMAIL,
        password: TEST_VENDOR_PASSWORD,
      });

      if (response.data.access_token) {
        this.vendorToken = response.data.access_token;
        this.addResult('Vendor Login', true, 'Vendor authenticated successfully');
      } else {
        this.addResult('Vendor Login', false, 'No access token received');
      }
    } catch (error: any) {
      this.addResult('Vendor Login', false, `Login failed: ${error.response?.data?.message || error.message}`);
    }
  }

  private async testGetSubscriptionPlans(): Promise<void> {
    try {
      const response = await axios.get(`${BASE_URL}/api/admin/subscription-plans`, {
        headers: { Authorization: `Bearer ${this.adminToken}` },
      });

      const plans = response.data.data || response.data;
      if (Array.isArray(plans) && plans.length > 0) {
        // Store plan IDs for later tests
        plans.forEach((plan: any) => {
          if (plan.plan_type === 'basic') this.planIds.basic = plan.id || plan._id;
          if (plan.plan_type === 'premium') this.planIds.premium = plan.id || plan._id;
          if (plan.plan_type === 'enterprise') this.planIds.enterprise = plan.id || plan._id;
        });

        this.addResult('Get Subscription Plans', true, `Found ${plans.length} plans`, {
          planCount: plans.length,
          planTypes: plans.map((p: any) => p.plan_type),
        });
      } else {
        this.addResult('Get Subscription Plans', false, 'No plans found');
      }
    } catch (error: any) {
      this.addResult('Get Subscription Plans', false, `Failed: ${error.response?.data?.message || error.message}`);
    }
  }

  private async testCreateCustomPlan(): Promise<void> {
    try {
      const planData = {
        name_en: 'Test Plan',
        name_ar: 'خطة اختبار',
        description_en: 'Test plan for integration testing',
        description_ar: 'خطة اختبار للاختبار التكاملي',
        slug: 'test-plan-' + Date.now(),
        monthly_price: 19.99,
        yearly_price: 199.99,
        currency: 'KWD',
        trial_period_days: 7,
        features: {
          max_products: 25,
          analytics: false,
          priority_support: false,
          custom_branding: false,
          api_access: false,
          dedicated_manager: false,
          white_label: false,
          advanced_reporting: false,
          marketing_tools: false,
          inventory_management: false,
        },
        plan_type: 'custom',
      };

      const response = await axios.post(`${BASE_URL}/api/admin/subscription-plans`, planData, {
        headers: { Authorization: `Bearer ${this.adminToken}` },
      });

      this.addResult('Create Custom Plan', true, 'Custom plan created successfully', {
        planId: response.data.data?.id || response.data.id,
        planName: response.data.data?.name_en || response.data.name_en,
      });
    } catch (error: any) {
      this.addResult('Create Custom Plan', false, `Failed: ${error.response?.data?.message || error.message}`);
    }
  }

  private async testGetSubscriptionAnalytics(): Promise<void> {
    try {
      const response = await axios.get(`${BASE_URL}/api/admin/subscription-analytics`, {
        headers: { Authorization: `Bearer ${this.adminToken}` },
      });

      const analytics = response.data.data || response.data;
      this.addResult('Get Subscription Analytics', true, 'Analytics retrieved successfully', {
        totalSubscriptions: analytics.totalSubscriptions || 0,
        activeSubscriptions: analytics.activeSubscriptions || 0,
        mrr: analytics.monthlyRecurringRevenue || 0,
      });
    } catch (error: any) {
      this.addResult('Get Subscription Analytics', false, `Failed: ${error.response?.data?.message || error.message}`);
    }
  }

  private async testVendorViewPlans(): Promise<void> {
    try {
      const response = await axios.get(`${BASE_URL}/api/vendor/subscriptions/plans`, {
        headers: { Authorization: `Bearer ${this.vendorToken}` },
      });

      const plans = response.data.data || response.data;
      if (Array.isArray(plans) && plans.length > 0) {
        this.addResult('Vendor View Plans', true, `Vendor can see ${plans.length} available plans`);
      } else {
        this.addResult('Vendor View Plans', false, 'No plans available for vendor');
      }
    } catch (error: any) {
      this.addResult('Vendor View Plans', false, `Failed: ${error.response?.data?.message || error.message}`);
    }
  }

  private async testVendorCheckCurrentSubscription(): Promise<void> {
    try {
      const response = await axios.get(`${BASE_URL}/api/vendor/subscriptions`, {
        headers: { Authorization: `Bearer ${this.vendorToken}` },
      });

      // If vendor has subscription, that's fine
      // If no subscription (404), that's also expected for new vendor
      this.addResult('Vendor Check Current Subscription', true, 'Subscription status checked successfully');
    } catch (error: any) {
      if (error.response?.status === 404) {
        this.addResult('Vendor Check Current Subscription', true, 'No existing subscription (expected for new vendor)');
      } else {
        this.addResult('Vendor Check Current Subscription', false, `Failed: ${error.response?.data?.message || error.message}`);
      }
    }
  }

  private async testVendorCreateSubscription(): Promise<void> {
    if (!this.planIds.basic) {
      this.addResult('Vendor Create Subscription', false, 'No basic plan ID available');
      return;
    }

    try {
      const subscriptionData = {
        planId: this.planIds.basic,
        billingCycle: 'monthly',
        autoRenew: true,
        paymentMethodId: 1,
        customerInfo: {
          name: 'Test Vendor',
          email: TEST_VENDOR_EMAIL,
          mobile: '+96512345678',
        },
      };

      const response = await axios.post(`${BASE_URL}/api/vendor/subscriptions/checkout`, subscriptionData, {
        headers: { Authorization: `Bearer ${this.vendorToken}` },
      });

      const result = response.data.data || response.data;
      if (result.checkoutUrl) {
        this.addResult('Vendor Create Subscription', true, 'Subscription checkout created successfully', {
          subscriptionId: result.subscription?.id,
          checkoutUrl: result.checkoutUrl,
          invoiceId: result.invoiceId,
        });
      } else {
        this.addResult('Vendor Create Subscription', false, 'No checkout URL received');
      }
    } catch (error: any) {
      this.addResult('Vendor Create Subscription', false, `Failed: ${error.response?.data?.message || error.message}`);
    }
  }

  private async testVendorCheckFeatures(): Promise<void> {
    try {
      const response = await axios.get(`${BASE_URL}/api/vendor/subscription/features`, {
        headers: { Authorization: `Bearer ${this.vendorToken}` },
      });

      const features = response.data.data || response.data;
      this.addResult('Vendor Check Features', true, 'Features retrieved successfully', {
        planName: features.planName,
        planType: features.planType,
        availableFeatures: features.availableFeatures?.length || 0,
        maxProducts: features.limits?.maxProducts,
      });
    } catch (error: any) {
      this.addResult('Vendor Check Features', false, `Failed: ${error.response?.data?.message || error.message}`);
    }
  }

  private async testVendorCheckProductLimit(): Promise<void> {
    try {
      const response = await axios.get(`${BASE_URL}/api/vendor/subscription/features/product-limit`, {
        headers: { Authorization: `Bearer ${this.vendorToken}` },
      });

      const limit = response.data.data || response.data;
      this.addResult('Vendor Check Product Limit', true, 'Product limit checked successfully', {
        canAddProduct: limit.canAddProduct,
        currentCount: limit.currentCount,
        limit: limit.limit,
      });
    } catch (error: any) {
      this.addResult('Vendor Check Product Limit', false, `Failed: ${error.response?.data?.message || error.message}`);
    }
  }

  private async testFeatureAccessChecks(): Promise<void> {
    const featuresToTest = ['advanced_analytics', 'api_access', 'white_label'];

    for (const feature of featuresToTest) {
      try {
        const response = await axios.get(`${BASE_URL}/api/vendor/subscription/features/check/${feature}`, {
          headers: { Authorization: `Bearer ${this.vendorToken}` },
        });

        const access = response.data.data || response.data;
        this.addResult(`Feature Access: ${feature}`, true, `Access check completed`, {
          hasAccess: access.hasAccess,
          reason: access.reason,
        });
      } catch (error: any) {
        this.addResult(`Feature Access: ${feature}`, false, `Failed: ${error.response?.data?.message || error.message}`);
      }
    }
  }

  private async testPlanUpgrade(): Promise<void> {
    if (!this.planIds.premium) {
      this.addResult('Plan Upgrade Test', false, 'No premium plan ID available');
      return;
    }

    try {
      const upgradeData = {
        newPlanId: this.planIds.premium,
        newBillingCycle: 'monthly',
        prorationBehavior: 'immediate',
      };

      const response = await axios.put(`${BASE_URL}/api/vendor/subscriptions/upgrade`, upgradeData, {
        headers: { Authorization: `Bearer ${this.vendorToken}` },
      });

      this.addResult('Plan Upgrade Test', true, 'Plan upgrade initiated successfully', {
        prorationAmount: response.data.data?.prorationAmount,
        effectiveDate: response.data.data?.effectiveDate,
      });
    } catch (error: any) {
      // Upgrade might fail if no active subscription, which is expected
      if (error.response?.status === 404) {
        this.addResult('Plan Upgrade Test', true, 'Upgrade test completed (no active subscription to upgrade)');
      } else {
        this.addResult('Plan Upgrade Test', false, `Failed: ${error.response?.data?.message || error.message}`);
      }
    }
  }

  private addResult(name: string, success: boolean, message: string, data?: any): void {
    this.results.push({ name, success, message, data });
    const status = success ? '✅' : '❌';
    console.log(`${status} ${name}: ${message}`);
    if (data && Object.keys(data).length > 0) {
      console.log(`   Data:`, JSON.stringify(data, null, 2));
    }
    console.log('');
  }

  private displayResults(): void {
    const totalTests = this.results.length;
    const passedTests = this.results.filter(r => r.success).length;
    const failedTests = totalTests - passedTests;

    console.log('\n' + '='.repeat(60));
    console.log('📊 TEST RESULTS SUMMARY');
    console.log('='.repeat(60));
    console.log(`Total Tests: ${totalTests}`);
    console.log(`✅ Passed: ${passedTests}`);
    console.log(`❌ Failed: ${failedTests}`);
    console.log(`Success Rate: ${((passedTests / totalTests) * 100).toFixed(1)}%`);

    if (failedTests > 0) {
      console.log('\n❌ FAILED TESTS:');
      this.results
        .filter(r => !r.success)
        .forEach(result => {
          console.log(`   • ${result.name}: ${result.message}`);
        });
    }

    console.log('\n🎯 NEXT STEPS:');
    if (passedTests === totalTests) {
      console.log('   🎉 All tests passed! Your subscription system is working correctly.');
      console.log('   📝 You can now:');
      console.log('      • Test with real payment flows');
      console.log('      • Set up production MyFatoorah credentials');
      console.log('      • Configure webhook endpoints');
      console.log('      • Deploy to production environment');
    } else {
      console.log('   🔧 Some tests failed. Please:');
      console.log('      • Check server logs for detailed error messages');
      console.log('      • Verify database connectivity');
      console.log('      • Ensure test users exist with correct credentials');
      console.log('      • Run: npm run seed:subscription-plans');
    }

    console.log('\n📚 For detailed testing guide, see: SUBSCRIPTION_TESTING_GUIDE.md');
    console.log('🔗 For API reference, see: API_QUICK_REFERENCE.md');
    console.log('');
  }
}

// Run the tests
async function main() {
  const tester = new SubscriptionSystemTester();
  await tester.runAllTests();
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

main().catch(error => {
  console.error('Test suite failed:', error);
  process.exit(1);
});