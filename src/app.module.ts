import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import * as dotenv from 'dotenv';
import { AddressesModule } from './addresses/addresses.module';
import { AdminKycConfigurationsModule } from './admin-kyc-configurations';
import { AuthModule } from './auth/auth.module';
import { CategoriesModule } from './categories/categories.module';
import { CouponsModule } from './coupons';
import { FaqsModule } from './faqs/faqs.module';
import { FavouritesModule } from './favourites/favourites.module';
import { HealthModule } from './health/health.module';
import { HomeModule } from './home/home.module';
import { KycDocumentsModule } from './kyc-documents/kyc-documents.module';
import { KycModule } from './kyc/kyc.module';
import { UserPointsModule } from './loyalty/loyalty.module';
import { LoyaltyPointUsageModule } from './loyalty-point-usage/loyalty-point-usage.module';
import { MailModule } from './mail/mail.module';
import { AppNotificationsModule } from './app-notifications/app-notifications.module';
import { NotificationsModule } from './notifications/notifications.module';
import { OrdersModule } from './orders/orders.module';
import { ProductsModule } from './products/products.module';
import { ProfilesModule } from './profiles/profiles.module';
import { PromotionsModule } from './promotions/promotions.module';
import { RedisModule } from './redis/redis.module';
import { S3Module } from './s3/s3.module';
import { SubcategoriesModule } from './subcategories/subcategories.module';
import { UsersModule } from './users/users.module';
import { VendorsModule } from './vendors/vendors.module';
import { MyFatoorahModule } from './payments/myfatoorah.module';
import { ReviewsModule } from './reviews/reviews.module';
import { DashboardAnalyticsModule } from './dashboard-analytics/dashboard-analytics.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { GeneralSettingsModule } from './general-settings/general-settings.module';
import { CmsManagementModule } from './cms-management/cms-management.module';
import { PayoutPoliciesModule } from './payout-policies/payout-policies.module';
import { PointsConversionRateModule } from './points-conversion-rate/points-conversion-rate.module';
import { PayoutsModule } from './payouts/payouts.module';

dotenv.config();

@Module({
  imports: [
    MongooseModule.forRoot(process.env.MONGO_URI || 'mongodb://localhost:27017/buzoku', {
      autoCreate: true,
      dbName: process.env.MONGO_DB || 'buzoku',
    }),
    RedisModule,
    HealthModule,
    UsersModule,
    ProfilesModule,
    AddressesModule,
    AuthModule,
    NotificationsModule,
    AppNotificationsModule,
    FaqsModule,
    MailModule,
    KycModule,
    VendorsModule,
    CategoriesModule,
    SubcategoriesModule,
    ProductsModule,
    PromotionsModule,
    HomeModule,
    S3Module,
    FavouritesModule,
    CouponsModule,
    AdminKycConfigurationsModule,
    KycDocumentsModule,
    OrdersModule,
    UserPointsModule,
    LoyaltyPointUsageModule,
    MyFatoorahModule,
    ReviewsModule,
    DashboardAnalyticsModule,
    SubscriptionsModule,
    GeneralSettingsModule,
    CmsManagementModule,
    PayoutPoliciesModule,
    PointsConversionRateModule,
    PayoutsModule,
  ],
})
export class AppModule {}
