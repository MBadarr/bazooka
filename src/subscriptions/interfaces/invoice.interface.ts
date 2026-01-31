import { Document } from 'mongoose';
import { InvoiceStatus } from '../enums';

export interface IInvoice {
  invoice_number: string;
  vendor_subscription_id?: string;
  vendor_id: string;
  plan_id: string;
  amount_subtotal: number;
  amount_tax: number;
  amount_discount: number;
  amount_total: number;
  amount_paid: number;
  currency: string;
  status: InvoiceStatus;
  billing_period_start: Date;
  billing_period_end: Date;
  due_date: Date;
  paid_at?: Date;
  myfatoorah_invoice_id?: string;
  myfatoorah_payment_id?: string;
  pdf_url?: string;
  payment_method?: string;
  notes?: string;
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export interface IInvoiceDocument extends IInvoice, Document {}
