// MongoDB script to reset coupon usage for testing
// Run this in MongoDB shell or MongoDB Compass

// Reset the specific coupon usage count
db.coupons.updateOne(
  { code: "TUYZL87J" },
  { 
    $set: { 
      usageCount: 0 
    } 
  }
);

// Remove user-specific usage records for this coupon
db.couponusages.deleteMany({
  couponCode: "TUYZL87J",
  userId: ObjectId("68dfd927d4e7e666b3b05b98")
});

// Verify the changes
print("Coupon after reset:");
db.coupons.findOne({ code: "TUYZL87J" }, { code: 1, usageCount: 1, perUserLimit: 1, maxUsage: 1 });

print("User usage records for this coupon:");
db.couponusages.find({
  couponCode: "TUYZL87J",
  userId: ObjectId("68dfd927d4e7e666b3b05b98")
}).count();