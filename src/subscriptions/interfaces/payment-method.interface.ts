import { Document } from 'mongoose';
import { PaymentMethodType } from '../enums';

export interface IPaymentMethod {
  vendor_id: string;
  type: PaymentMethodType;
  is_default: boolean;
  myfatoorah_payment_method_id: string;
  card_last_four?: string;
  card_brand?: string;
  card_exp_month?: number;
  card_exp_year?: number;
  bank_name?: string;
  account_holder_name?: string;
  wallet_provider?: string;
  is_active: boolean;
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPaymentMethodDocument extends IPaymentMethod, Document {}
