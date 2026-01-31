// Complete analytics validation script
const { MongoClient } = require('mongodb');

async function validateAnalytics() {
  const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://localhost:27017/buzoku');
  
  try {
    await client.connect();
    const db = client.db();
    
    console.log('=== Complete Analytics Validation ===\n');
    
    const now = new Date();
    const lastMonth = new Date(now);
    lastMonth.setMonth(lastMonth.getMonth() - 1);
    
    console.log(`Current Date: ${now.toISOString()}`);
    console.log(`Last Month Cutoff: ${lastMonth.toISOString()}\n`);
    
    // 1. USERS VALIDATION
    console.log('📊 USERS VALIDATION:');
    const totalUsers = await db.collection('users').countDocuments({ status: { $ne: 'blocked' } });
    const totalUsersLastMonth = await db.collection('users').countDocuments({ 
      status: { $ne: 'blocked' },
      createdAt: { $lte: lastMonth }
    });
    
    const clientUsers = await db.collection('users').countDocuments({ 
      status: { $ne: 'blocked' }, 
      roles: { $in: ['client'] } 
    });
    const vendorUsers = await db.collection('users').countDocuments({ 
      status: { $ne: 'blocked' }, 
      roles: { $in: ['vendor'] } 
    });
    
    console.log(`- Total Users Now: ${totalUsers}`);
    console.log(`- Total Users Last Month: ${totalUsersLastMonth}`);
    console.log(`- Client Users: ${clientUsers}`);
    console.log(`- Vendor Users: ${vendorUsers}`);
    console.log(`- User Growth: ${totalUsersLastMonth > 0 ? Math.round(((totalUsers - totalUsersLastMonth) / totalUsersLastMonth) * 100) : 100}%`);
    
    // 2. VENDORS VALIDATION
    console.log('\n🏪 VENDORS VALIDATION:');
    const vendorUserIds = await db.collection('users')
      .find({ roles: { $in: ['vendor'] }, status: { $ne: 'blocked' } }, { _id: 1 })
      .toArray();
    
    const activeVendors = await db.collection('vendors').countDocuments({
      userId: { $in: vendorUserIds.map(u => u._id) },
      status: 'active'
    });
    
    const activeVendorsLastMonth = await db.collection('vendors').countDocuments({
      userId: { $in: vendorUserIds.map(u => u._id) },
      status: 'active',
      createdAt: { $lte: lastMonth }
    });
    
    console.log(`- Vendor Users: ${vendorUserIds.length}`);
    console.log(`- Active Vendor Profiles Now: ${activeVendors}`);
    console.log(`- Active Vendor Profiles Last Month: ${activeVendorsLastMonth}`);
    console.log(`- Vendor Growth: ${activeVendorsLastMonth > 0 ? Math.round(((activeVendors - activeVendorsLastMonth) / activeVendorsLastMonth) * 100) : (activeVendors > 0 ? 100 : 0)}%`);
    
    // 3. ORDERS VALIDATION
    console.log('\n📦 ORDERS VALIDATION:');
    const totalOrders = await db.collection('orders').countDocuments();
    const totalOrdersLastMonth = await db.collection('orders').countDocuments({
      createdAt: { $lte: lastMonth }
    });
    
    console.log(`- Total Orders Now: ${totalOrders}`);
    console.log(`- Total Orders Last Month: ${totalOrdersLastMonth}`);
    console.log(`- Order Growth: ${totalOrdersLastMonth > 0 ? Math.round(((totalOrders - totalOrdersLastMonth) / totalOrdersLastMonth) * 100) : 100}%`);
    
    // 4. REVENUE VALIDATION
    console.log('\n💰 REVENUE VALIDATION:');
    
    const revenueResult = await db.collection('orders').aggregate([
      { 
        $match: { 
          orderStatus: { $in: ['created', 'confirmed', 'delivered', 'completed', 'packing', 'picking', 'shipping', 'delivering'] },
          'totals.totalPayableCents': { $gt: 0 }
        } 
      },
      { 
        $group: { 
          _id: null, 
          totalRevenue: { $sum: '$totals.totalPayableCents' },
          orderCount: { $sum: 1 }
        } 
      }
    ]).toArray();
    
    const revenueResultLastMonth = await db.collection('orders').aggregate([
      { 
        $match: { 
          orderStatus: { $in: ['created', 'confirmed', 'delivered', 'completed', 'packing', 'picking', 'shipping', 'delivering'] },
          'totals.totalPayableCents': { $gt: 0 },
          createdAt: { $lte: lastMonth }
        } 
      },
      { 
        $group: { 
          _id: null, 
          totalRevenue: { $sum: '$totals.totalPayableCents' },
          orderCount: { $sum: 1 }
        } 
      }
    ]).toArray();
    
    const currentRevenue = revenueResult.length > 0 ? revenueResult[0].totalRevenue / 100 : 0;
    const lastMonthRevenue = revenueResultLastMonth.length > 0 ? revenueResultLastMonth[0].totalRevenue / 100 : 0;
    
    console.log(`- Total Revenue Now: ${currentRevenue} KWD`);
    console.log(`- Total Revenue Last Month: ${lastMonthRevenue} KWD`);
    console.log(`- Revenue Growth: ${lastMonthRevenue > 0 ? Math.round(((currentRevenue - lastMonthRevenue) / lastMonthRevenue) * 100) : (currentRevenue > 0 ? 100 : 0)}%`);
    
    // 5. RECENT ACTIVITIES
    console.log('\n🕐 RECENT ACTIVITIES VALIDATION:');
    const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);
    
    const recentOrders = await db.collection('orders').find({
      orderStatus: { $in: ['created', 'confirmed'] },
      createdAt: { $gte: last24Hours }
    }).sort({ createdAt: -1 }).limit(5).toArray();
    
    console.log(`Recent Orders (last 24h): ${recentOrders.length}`);
    recentOrders.forEach((order, i) => {
      console.log(`${i + 1}. ${order.orderNumber} - ${order.createdAt}`);
    });
    
    // 6. ORDER BREAKDOWN BY DATE
    console.log('\n📅 ORDER BREAKDOWN BY DATE:');
    const ordersByDate = {};
    const allOrders = await db.collection('orders').find({}).sort({ createdAt: 1 }).toArray();
    
    allOrders.forEach(order => {
      const date = order.createdAt.toISOString().split('T')[0];
      if (!ordersByDate[date]) {
        ordersByDate[date] = { count: 0, revenue: 0 };
      }
      ordersByDate[date].count++;
      ordersByDate[date].revenue += (order.totals?.totalPayableCents || 0) / 100;
    });
    
    Object.entries(ordersByDate).forEach(([date, data]) => {
      console.log(`${date}: ${data.count} orders, ${data.revenue} KWD`);
    });
    
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await client.close();
  }
}

validateAnalytics();