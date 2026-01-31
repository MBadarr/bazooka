import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Category } from './categories/schemas/category.schema';
import { SubCategory } from './subcategories/schemas/subcategory.schema';
import { SubscriptionPlan } from './subscriptions/schemas/subscription-plan.schema';

function slugify(text: string) {
  return text
    .toString()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/&/g, 'and')
    .replace(/[^ -\u007f\w-]+/g, '')
    .replace(/--+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const categoryTranslations: Record<string, { arabicTitle: string; arabicDescription: string }> = {
  Groceries: { arabicTitle: 'بقالة', arabicDescription: 'الاحتياجات اليومية' },
  Electronics: { arabicTitle: 'إلكترونيات', arabicDescription: 'الأجهزة والأدوات' },
  Clothes: { arabicTitle: 'ملابس', arabicDescription: 'الملابس' },
  Children: { arabicTitle: 'أطفال', arabicDescription: 'مستلزمات الأطفال' },
  Home: { arabicTitle: 'المنزل', arabicDescription: 'مستلزمات المنزل' },
  Accessories: { arabicTitle: 'إكسسوارات', arabicDescription: 'الإكسسوارات' },
  Beauty: { arabicTitle: 'الجمال', arabicDescription: 'العناية بالجمال' },
  Stationery: { arabicTitle: 'أدوات مكتبية', arabicDescription: 'أدوات مكتبية ومدرسية' },
};

const subCategoryTranslations: Record<string, string> = {
  'Fresh Produce': 'منتجات طازجة',
  'Dairy & Eggs': 'الألبان والبيض',
  'Meat & Seafood': 'اللحوم والمأكولات البحرية',
  Bakery: 'مخبوزات',
  'Pantry Staples': 'مؤن المطبخ',
  Beverages: 'المشروبات',
  Frozen: 'مجمدات',
  Snacks: 'وجبات خفيفة',
  Healthy: 'صحي',
  'Kids Food': 'طعام الأطفال',
  Sauces: 'صلصات',
};

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);

  const categoryModel = app.get<Model<Category>>(getModelToken(Category.name));
  const subCategoryModel = app.get<Model<SubCategory>>(getModelToken(SubCategory.name));
  const subscriptionPlanModel = app.get<Model<SubscriptionPlan>>(
    getModelToken(SubscriptionPlan.name)
  );

  // Define categories and subcategories per provided images
  const categories = [
    {
      title: 'Groceries',
      iconUrl:
        'https://buzoku-bucket-vga.s3.me-central-1.amazonaws.com/uploads/68cd620bd9fc01e6ace574c1/722f3f72-36bc-4b8a-8297-8872395374c2.jpg',
      description: 'Daily essentials',
      subCategories: [
        { title: 'Fresh Produce', description: 'Fresh fruits and vegetables' },
        { title: 'Dairy & Eggs', description: 'Milk, cheese, yogurt and eggs' },
        { title: 'Meat & Seafood', description: 'Fresh and frozen meat and seafood' },
        { title: 'Bakery', description: 'Bread, pastries and baked goods' },
        { title: 'Pantry Staples', description: 'Rice, pasta, oils and essentials' },
        { title: 'Beverages', description: 'Juices, soft drinks, water, tea and coffee' },
        { title: 'Frozen', description: 'Frozen meals, veggies and desserts' },
        { title: 'Snacks', description: 'Chips, biscuits, chocolates and more' },
        { title: 'Healthy', description: 'Organic and health-focused items' },
        { title: 'Kids Food', description: 'Food and snacks for kids' },
        { title: 'Sauces', description: 'Ketchup, mayo, dressings and sauces' },
      ],
    },
    {
      title: 'Electronics',
      iconUrl:
        'https://buzoku-bucket-vga.s3.me-central-1.amazonaws.com/uploads/68cd620bd9fc01e6ace574c1/36cf1ff3-0825-49d1-80dc-40a700bc9b7c.jpg',
      description: 'Gadgets & devices',
      subCategories: [],
    },
    {
      title: 'Clothes',
      iconUrl:
        'https://buzoku-bucket-vga.s3.me-central-1.amazonaws.com/uploads/68cd620bd9fc01e6ace574c1/8ce6ae9c-53b6-446f-9230-a99d90b6dafc.jpg',
      description: 'Apparel and fashion',
      subCategories: [],
    },
    {
      title: 'Children',
      iconUrl:
        'https://buzoku-bucket-vga.s3.me-central-1.amazonaws.com/uploads/68cd620bd9fc01e6ace574c1/dd7fff03-3a62-4632-84e2-ffaf04e067de.jpg',
      description: 'Kids essentials',
      subCategories: [],
    },
    {
      title: 'Home',
      iconUrl:
        'https://buzoku-bucket-vga.s3.me-central-1.amazonaws.com/uploads/68cd620bd9fc01e6ace574c1/acaf12c1-a79b-4b12-b25c-0c351cfd3afe.jpg',
      description: 'Home essentials',
      subCategories: [],
    },
    {
      title: 'Accessories',
      iconUrl:
        'https://buzoku-bucket-vga.s3.me-central-1.amazonaws.com/uploads/68cd620bd9fc01e6ace574c1/dab5cef0-e3f7-477f-8d50-80fc992970fc.jpg',
      description: 'Accessories and more',
      subCategories: [],
    },
    {
      title: 'Beauty',
      iconUrl:
        'https://buzoku-bucket-vga.s3.me-central-1.amazonaws.com/uploads/68cd620bd9fc01e6ace574c1/f8a3e679-8dab-486f-8892-5dd9f0af0187.jpg',
      description: 'Beauty & Personal Care',
      subCategories: [],
    },
    {
      title: 'Stationery',
      iconUrl:
        'https://buzoku-bucket-vga.s3.me-central-1.amazonaws.com/uploads/68cd620bd9fc01e6ace574c1/99570e6d-c9cf-4591-a549-143b62743662.jpg',
      description: 'Office & school supplies',
      subCategories: [],
    },
  ];

  // Insert categories + subcategories
  for (const [catIdx, cat] of categories.entries()) {
    const category = await categoryModel.create({
      title: cat.title,
      iconUrl: cat.iconUrl,
      description: cat.description,
      slug: slugify(cat.title),
      isActive: true,
      sortOrder: catIdx,
      metadata: {},
      arabicTitle: categoryTranslations[cat.title]?.arabicTitle || cat.title,
      arabicDescription: categoryTranslations[cat.title]?.arabicDescription || cat.description,
    });

    const subs = cat.subCategories.map((s, subIdx) => ({
      ...s,
      slug: slugify(s.title),
      isActive: true,
      sortOrder: subIdx,
      metadata: {},
      categoryId: category._id,
      arabicTitle: subCategoryTranslations[s.title] || s.title,
      arabicDescription: s.description || s.title,
    }));

    if (subs.length) {
      await subCategoryModel.insertMany(subs);
    }
  }

  console.log('✅ Categories & Subcategories seeded successfully!');

  // Seed subscription plans
  const subscriptionPlans = [
    {
      name: 'Basic Plan',
      description: 'Perfect for small vendors getting started',
      arabicName: 'الخطة الأساسية',
      arabicDescription: 'مثالية للبائعين الصغار الذين يبدؤون',
      price: 29.99,
      currency: 'KWD',
      billingCycle: 'monthly',
      trialPeriodDays: 14,
      features: [
        'Up to 50 products',
        'Basic analytics',
        'Email support',
        'Standard commission rates',
      ],
      arabicFeatures: [
        'حتى 50 منتج',
        'تحليلات أساسية',
        'دعم عبر البريد الإلكتروني',
        'معدلات عمولة قياسية',
      ],
      maxProducts: 50,
      maxOrders: 100,
      commissionRate: 5.0,
      isActive: true,
      sortOrder: 1,
    },
    {
      name: 'Professional Plan',
      description: 'Ideal for growing businesses',
      arabicName: 'الخطة المهنية',
      arabicDescription: 'مثالية للشركات النامية',
      price: 59.99,
      currency: 'KWD',
      billingCycle: 'monthly',
      trialPeriodDays: 14,
      features: [
        'Up to 200 products',
        'Advanced analytics',
        'Priority support',
        'Reduced commission rates',
        'Marketing tools',
      ],
      arabicFeatures: [
        'حتى 200 منتج',
        'تحليلات متقدمة',
        'دعم أولوية',
        'معدلات عمولة مخفضة',
        'أدوات التسويق',
      ],
      maxProducts: 200,
      maxOrders: 500,
      commissionRate: 3.5,
      isActive: true,
      sortOrder: 2,
    },
    {
      name: 'Enterprise Plan',
      description: 'For large-scale operations',
      arabicName: 'خطة المؤسسة',
      arabicDescription: 'للعمليات واسعة النطاق',
      price: 99.99,
      currency: 'KWD',
      billingCycle: 'monthly',
      trialPeriodDays: 14,
      features: [
        'Unlimited products',
        'Premium analytics',
        '24/7 phone support',
        'Lowest commission rates',
        'Advanced marketing tools',
        'Custom integrations',
      ],
      arabicFeatures: [
        'منتجات غير محدودة',
        'تحليلات متميزة',
        'دعم هاتفي على مدار الساعة',
        'أقل معدلات عمولة',
        'أدوات تسويق متقدمة',
        'تكاملات مخصصة',
      ],
      maxProducts: -1, // unlimited
      maxOrders: -1, // unlimited
      commissionRate: 2.0,
      isActive: true,
      sortOrder: 3,
    },
  ];

  // Check if subscription plans already exist
  const existingPlans = await subscriptionPlanModel.countDocuments();
  if (existingPlans === 0) {
    await subscriptionPlanModel.insertMany(subscriptionPlans);
    console.log('✅ Subscription plans seeded successfully!');
  } else {
    console.log('ℹ️ Subscription plans already exist, skipping seed');
  }

  await app.close();
}

bootstrap();
