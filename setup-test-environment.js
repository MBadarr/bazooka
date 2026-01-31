// MongoDB setup script for comprehensive testing
// Run this in MongoDB shell or MongoDB Compass before testing

print("Setting up test environment for comprehensive order testing...");

// 1. Reset coupon usage for testing
print("1. Resetting coupon usage...");
db.coupons.updateOne(
  { code: "TUYZL87J" },
  { 
    $set: { 
      usageCount: 0,
      isActive: true
    } 
  }
);

// Remove any existing user coupon usage records
db.couponusages.deleteMany({
  couponCode: "TUYZL87J",
  userId: ObjectId("68dfd927d4e7e666b3b05b98")
});

// 2. Ensure user has sufficient loyalty points
print("2. Setting up user loyalty points...");
db.userpoints.updateOne(
  { userId: "68dfd927d4e7e666b3b05b98" },
  { 
    $set: { 
      totalPoints: 5000,
      totalEarned: 10000,
      totalRedeemed: 5000,
      totalPurchased: 0
    } 
  },
  { upsert: true }
);

// 3. Verify coupon configuration
print("3. Checking coupon configuration...");
const coupon = db.coupons.findOne({ code: "TUYZL87J" });
if (coupon) {
  print("✅ Coupon found:");
  print("   Code: " + coupon.code);
  print("   Type: " + coupon.type);
  print("   Discount: " + coupon.discount + "%");
  print("   Active: " + coupon.isActive);
  print("   Usage Count: " + coupon.usageCount);
  print("   Per User Limit: " + coupon.perUserLimit);
} else {
  print("❌ Coupon TUYZL87J not found!");
}

// 4. Check if promotion exists
print("4. Checking promotion...");
const promotion = db.promotions.findOne({ _id: ObjectId("68dfe8a1329de0a375d28cec") });
if (promotion) {
  print("✅ Promotion found:");
  print("   ID: " + promotion._id);
  print("   Title: " + promotion.title);
  print("   Discount Type: " + promotion.discountType);
  print("   Discount Value: " + promotion.discountValue + "%");
  print("   Active: " + promotion.isActive);
  print("   Vendor ID: " + promotion.vendorId);
} else {
  print("⚠️  Promotion 68dfe8a1329de0a375d28cec not found - promotion tests will show no discount");
}

// 5. Verify product exists
print("5. Checking product...");
const product = db.products.findOne({ _id: ObjectId("68dfe62c329de0a375d28c93") });
if (product) {
  print("✅ Product found:");
  print("   ID: " + product._id);
  print("   Title: " + product.title);
  print("   Price: " + product.productPrice + " KWD");
  print("   Stock: " + product.totalStock);
  print("   Active: " + product.isActive);
} else {
  print("❌ Product 68dfe62c329de0a375d28c93 not found!");
}

// 6. Check user points
print("6. Verifying user loyalty points...");
const userPoints = db.userpoints.findOne({ userId: "68dfd927d4e7e666b3b05b98" });
if (userPoints) {
  print("✅ User points found:");
  print("   Total Points: " + userPoints.totalPoints);
  print("   Total Earned: " + userPoints.totalEarned);
  print("   Total Redeemed: " + userPoints.totalRedeemed);
} else {
  print("❌ User points record not found!");
}

print("\n🎯 Test Environment Setup Complete!");
print("\nYou can now run the comprehensive test payloads:");
print("1. test-payload-1-all-discounts.json - Tests all discount types");
print("2. test-payload-2-coupon-only.json - Tests coupon discount only");
print("3. test-payload-3-loyalty-only.json - Tests loyalty points only");
print("4. test-payload-4-promotion-only.json - Tests promotion only");
print("5. test-payload-5-no-discounts.json - Tests baseline order");
print("6. test-payload-6-multiple-items.json - Tests multiple items");

print("\n📋 Expected Results Summary:");
print("- Coupon: 30% discount on order total");
print("- Loyalty: 100 points = 1 KWD discount");
print("- Promotion: Variable % (if promotion exists)");
print("- All discounts should be properly attributed to items");
print("- Console logs will show detailed breakdown");