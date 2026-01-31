import { Document } from 'mongoose';
import { SubscriptionPlanStatus } from '../enums';

export interface ISubscriptionPlanFeatures {
  max_products: number | 'unlimited';
  analytics: boolean;
  priority_support: boolean;
  custom_branding: boolean;
  api_access: boolean;
  dedicated_manager: boolean;
  white_label: boolean;
  advanced_reporting: boolean;
  marketing_tools?: boolean;
  inventory_management?: boolean;
}

export interface ISubscriptionPlan {
  name_en: string;
  name_ar: string;
  description_en: string;
  description_ar: string;
  slug: string;
  monthly_price: number;
  yearly_price: number;
  currency: string;
  trial_period_days?: number;
  features: ISubscriptionPlanFeatures;
  status: SubscriptionPlanStatus;
  is_premium: boolean;
  is_popular: boolean;
  is_enterprise: boolean;
  color: string;
  icon: string;
  sort_order: number;
  created_by: string;
  updated_by?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ISubscriptionPlanDocument extends ISubscriptionPlan, Document {}
