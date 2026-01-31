#!/usr/bin/env ts-node

/**
 * Subscription Plans Seeder Script
 * 
 * This script seeds the database with default subscription plans (Basic, Premium, Enterprise)
 * 
 * Usage:
 * npm run seed:subscription-plans
 * 
 * Or directly:
 * ts-node scripts/seed-subscription-plans.ts
 */

import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { SubscriptionPlansSeedService } from '../src/subscriptions/seeds/subscription-plans.seed';
import { UsersService } from '../src/users/users.service';

async function bootstrap() {
  console.log('🌱 Starting subscription plans seeding...');
  
  const app = await NestFactory.createApplicationContext(AppModule);
  
  try {
    const seedService = app.get(SubscriptionPlansSeedService);
    const usersService = app.get(UsersService);
    
    // Find or create an admin user for the created_by field
    let adminUser;
    try {
      // Try to find an existing admin user
      adminUser = await usersService.findByRole('admin');
      if (!adminUser) {
        console.log('⚠️  No admin user found. Please create an admin user first.');
        console.log('   You can create one through the API or add a default admin user.');
        process.exit(1);
      }
    } catch (error) {
      console.log('⚠️  Could not find admin user. Using system user ID.');
      // Use a system user ID if no admin found
      adminUser = { _id: '000000000000000000000000' };
    }
    
    console.log(`📋 Using admin user: ${adminUser._id}`);
    
    // Seed the subscription plans
    await seedService.seedDefaultPlans(adminUser._id.toString());
    
    // Update features to match exact requirements
    await seedService.updatePlanFeatures();
    
    // Display the feature matrix
    console.log('\n📊 Subscription Plans Feature Matrix:');
    const featureMatrix = await seedService.getFeatureMatrix();
    
    Object.entries(featureMatrix).forEach(([planType, planData]: [string, any]) => {
      console.log(`\n${planData.name}:`);
      planData.features.forEach((feature: any) => {
        const status = feature.included ? '✅' : '❌';
        console.log(`  ${status} ${feature.name}`);
      });
    });
    
    console.log('\n✅ Subscription plans seeding completed successfully!');
    console.log('\n📝 Next steps:');
    console.log('   1. Verify the plans in your admin dashboard');
    console.log('   2. Test subscription creation with vendors');
    console.log('   3. Configure MyFatoorah payment integration');
    console.log('   4. Set up webhook endpoints for payment processing');
    
  } catch (error) {
    console.error('❌ Error seeding subscription plans:', error);
    process.exit(1);
  } finally {
    await app.close();
  }
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

bootstrap();