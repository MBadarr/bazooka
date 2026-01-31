# ✅ Subscription System Setup Checklist

## 🚀 Quick Start (5 Minutes)

### Step 1: Verify Environment
- [ ] **MongoDB** is running on `mongodb://localhost:27017`
- [ ] **Redis** is running on `redis://127.0.0.1:6379`
- [ ] **Node.js** version 18+ is installed
- [ ] **Environment variables** are configured in `.env`

### Step 2: Install & Start
```bash
# Install dependencies (if not done)
npm install

# Start the server
npm run start:dev

# In another terminal, seed subscription plans
npm run seed:subscription-plans
```

### Step 3: Quick Test
```bash
# Test server health
curl http://localhost:3000/health

# Run automated tests
npm run test:subscription-system

# View API documentation
open http://localhost:3000/api/docs
```

---

## 📋 Detailed Setup Checklist

### ✅ **Prerequisites**
- [ ] Node.js 18+ installed
- [ ] MongoDB running and accessible
- [ ] Redis running and accessible
- [ ] MyFatoorah sandbox account (for payment testing)
- [ ] Admin user created in system
- [ ] Vendor user created in system

### ✅ **Environment Configuration**
- [ ] `MONGO_URI` set to your MongoDB connection string
- [ ] `REDIS_URL` set to your Redis connection string
- [ ] `JWT_SECRET` set to a strong secret key
- [ ] `MYFATOORAH_API_KEY` set to your MyFatoorah API key
- [ ] `MYFATOORAH_API_BASE_URL` set to sandbox URL
- [ ] `MYFATOORAH_WEBHOOK_SECRET` configured (optional for testing)
- [ ] `PUBLIC_URL` set to your server URL (for webhooks)

### ✅ **Database Setup**
- [ ] MongoDB connection successful
- [ ] Database collections created automatically
- [ ] Subscription plans seeded successfully
- [ ] Indexes created for performance

### ✅ **Application Setup**
- [ ] Server starts without errors
- [ ] All modules load successfully
- [ ] Background jobs are configured
- [ ] Swagger documentation accessible

### ✅ **User Setup**
- [ ] Admin user exists and can login
- [ ] Vendor user exists and can login
- [ ] JWT tokens generate successfully
- [ ] Role-based access working

---

## 🧪 Testing Checklist

### ✅ **Basic API Tests**
- [ ] Health endpoint responds: `GET /health`
- [ ] API documentation loads: `GET /api/docs`
- [ ] Admin login works: `POST /api/auth/login`
- [ ] Vendor login works: `POST /api/auth/login`

### ✅ **Admin Functionality**
- [ ] List subscription plans: `GET /api/admin/subscription-plans`
- [ ] Create custom plan: `POST /api/admin/subscription-plans`
- [ ] View analytics: `GET /api/admin/subscription-analytics`
- [ ] Manage subscriptions: `GET /api/admin/subscriptions`

### ✅ **Vendor Functionality**
- [ ] View available plans: `GET /api/vendor/subscriptions/plans`
- [ ] Create subscription: `POST /api/vendor/subscriptions/checkout`
- [ ] Check features: `GET /api/vendor/subscription/features`
- [ ] Check limits: `GET /api/vendor/subscription/features/product-limit`

### ✅ **Feature Access Control**
- [ ] Product limit enforcement works
- [ ] Advanced analytics blocked for Basic plan
- [ ] API access blocked for non-Enterprise plans
- [ ] Feature guards working correctly

### ✅ **Payment Integration**
- [ ] MyFatoorah checkout URL generated
- [ ] Payment completion updates subscription
- [ ] Webhook endpoints respond correctly
- [ ] Payment status updates processed

---

## 🔧 Troubleshooting Guide

### ❌ **Server Won't Start**
**Check:**
- [ ] MongoDB is running: `mongosh --eval "db.runCommand('ping')"`
- [ ] Redis is running: `redis-cli ping`
- [ ] Port 3000 is available: `lsof -i :3000`
- [ ] Environment variables are set: `cat .env`

**Fix:**
```bash
# Start MongoDB (if not running)
brew services start mongodb/brew/mongodb-community
# or
sudo systemctl start mongod

# Start Redis (if not running)
brew services start redis
# or
sudo systemctl start redis

# Kill process on port 3000 (if needed)
kill -9 $(lsof -ti:3000)
```

### ❌ **Seeding Fails**
**Check:**
- [ ] Database connection working
- [ ] Admin user exists
- [ ] No existing plans in database

**Fix:**
```bash
# Check database connection
mongosh buzoku --eval "db.stats()"

# Clear existing plans (if needed)
mongosh buzoku --eval "db.subscription_plans.deleteMany({})"

# Re-run seeding
npm run seed:subscription-plans
```

### ❌ **Authentication Fails**
**Check:**
- [ ] JWT_SECRET is set in .env
- [ ] User credentials are correct
- [ ] User has correct role (admin/vendor)

**Fix:**
```bash
# Check JWT secret
grep JWT_SECRET .env

# Test user login directly
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "your_email", "password": "your_password"}'
```

### ❌ **Feature Access Not Working**
**Check:**
- [ ] Vendor has active subscription
- [ ] Subscription plan has correct features
- [ ] Guards are properly applied to endpoints

**Fix:**
```bash
# Check vendor subscription
curl -H "Authorization: Bearer $VENDOR_TOKEN" \
  http://localhost:3000/api/vendor/subscriptions

# Check feature configuration
curl -H "Authorization: Bearer $VENDOR_TOKEN" \
  http://localhost:3000/api/vendor/subscription/features
```

### ❌ **Payment Integration Issues**
**Check:**
- [ ] MyFatoorah API key is valid
- [ ] Sandbox environment is configured
- [ ] Webhook URLs are accessible

**Fix:**
```bash
# Test MyFatoorah connection
curl -H "Authorization: Bearer $MYFATOORAH_API_KEY" \
  https://apitest.myfatoorah.com/v2/GetPaymentMethods

# Check webhook accessibility
curl http://localhost:3000/api/webhooks/subscriptions/test
```

---

## 📞 Support & Resources

### 📚 **Documentation**
- **Complete Testing Guide**: `SUBSCRIPTION_TESTING_GUIDE.md`
- **API Quick Reference**: `API_QUICK_REFERENCE.md`
- **Subscription Module README**: `src/subscriptions/README.md`
- **API Documentation**: `http://localhost:3000/api/docs`

### 🔧 **Useful Commands**
```bash
# View server logs
npm run start:dev

# Check database collections
mongosh buzoku --eval "show collections"

# Check Redis keys
redis-cli keys "*subscription*"

# Test specific endpoint
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/endpoint

# View background job status
# (Check server logs for BullMQ job processing)
```

### 🐛 **Debug Mode**
```bash
# Start with debug logging
DEBUG=* npm run start:dev

# Or set environment variable
NODE_ENV=development npm run start:dev
```

### 📊 **Monitoring**
- **Health Check**: `http://localhost:3000/health`
- **API Docs**: `http://localhost:3000/api/docs`
- **Server Logs**: Check console output
- **Database**: Use MongoDB Compass or mongosh
- **Redis**: Use Redis CLI or Redis Desktop Manager

---

## 🎯 **Success Criteria**

### ✅ **System is Ready When:**
1. **All health checks pass** ✅
2. **Subscription plans are seeded** ✅
3. **Admin can manage plans and subscriptions** ✅
4. **Vendors can subscribe and access features** ✅
5. **Feature access control works correctly** ✅
6. **Payment integration generates checkout URLs** ✅
7. **Webhooks process payment updates** ✅
8. **Analytics provide accurate data** ✅

### 🚀 **Ready for Production When:**
1. **All tests pass in staging environment** ✅
2. **MyFatoorah production credentials configured** ⏳
3. **Webhook endpoints are publicly accessible** ⏳
4. **SSL certificates are configured** ⏳
5. **Database backups are configured** ⏳
6. **Monitoring and alerting are set up** ⏳
7. **Load testing completed** ⏳

---

## 🎉 **Congratulations!**

If all items are checked, your subscription system is ready! 

**Next Steps:**
1. **Test with real payments** using MyFatoorah sandbox
2. **Configure production environment** with proper credentials
3. **Set up monitoring and alerting** for production
4. **Deploy to staging/production** environment
5. **Train your team** on the admin dashboard

**Happy Subscribing! 🚀**