import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  Invoice,
  InvoiceDocument,
  VendorSubscription,
  VendorSubscriptionDocument,
  SubscriptionPlan,
  SubscriptionPlanDocument,
} from '../schemas';
import { MyFatoorahService } from '../../payments/myfatoorah.service';
import { InvoiceStatus } from '../enums/invoice-status.enum';
import { BillingCycle } from '../enums/billing-cycle.enum';

export interface CreateInvoiceDto {
  vendorSubscriptionId?: string;
  vendorId: string;
  planId: string;
  billingPeriodStart: Date;
  billingPeriodEnd: Date;
  dueDate?: Date;
  lineItems?: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    periodStart?: Date;
    periodEnd?: Date;
  }>;
  notes?: string;
  metadata?: Record<string, unknown>;
}

export interface InvoiceFilters {
  vendorId?: string;
  status?: InvoiceStatus;
  dateFrom?: Date;
  dateTo?: Date;
  planId?: string;
  amountMin?: number;
  amountMax?: number;
}

export interface InvoicePagination {
  page: number;
  limit: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface RefundDto {
  amount?: number; // Partial refund amount, if not provided will refund full amount
  reason: string;
  refundToOriginalPayment?: boolean;
}

export interface RefundResult {
  invoice: InvoiceDocument;
  refundAmount: number;
  refundId: string;
  refundStatus: string;
}

@Injectable()
export class InvoicesService {
  private readonly logger = new Logger(InvoicesService.name);

  constructor(
    @InjectModel(Invoice.name)
    private invoiceModel: Model<InvoiceDocument>,
    @InjectModel(VendorSubscription.name)
    private subscriptionModel: Model<VendorSubscriptionDocument>,
    @InjectModel(SubscriptionPlan.name)
    private planModel: Model<SubscriptionPlanDocument>,
    private readonly myFatoorahService: MyFatoorahService
  ) {}

  /**
   * Generate invoice for billing period automatically
   */
  async generateInvoiceForBillingPeriod(
    subscriptionId: string,
    billingPeriodStart: Date,
    billingPeriodEnd: Date,
    createdBy: string
  ): Promise<InvoiceDocument> {
    if (!Types.ObjectId.isValid(subscriptionId)) {
      throw new BadRequestException('Invalid subscription ID');
    }

    const subscription = await this.subscriptionModel.findById(subscriptionId).populate('plan_id');

    if (!subscription) {
      throw new NotFoundException('Subscription not found');
    }

    let plan: SubscriptionPlanDocument;
    if (subscription.populated('plan_id') && typeof subscription.plan_id === 'object') {
      plan = subscription.plan_id as SubscriptionPlanDocument;
    } else {
      const foundPlan = await this.planModel.findById(subscription.plan_id);
      if (!foundPlan) {
        throw new NotFoundException('Subscription plan not found');
      }
      plan = foundPlan;
    }

    // Check if invoice already exists for this billing period
    const existingInvoice = await this.invoiceModel.findOne({
      vendor_subscription_id: subscriptionId,
      billing_period_start: billingPeriodStart,
      billing_period_end: billingPeriodEnd,
    });

    if (existingInvoice) {
      throw new ConflictException('Invoice already exists for this billing period');
    }

    // Calculate amounts
    const unitPrice =
      subscription.billing_cycle === BillingCycle.MONTHLY ? plan.monthly_price : plan.yearly_price;

    const subtotal = unitPrice;
    const taxRate = 0; // Kuwait doesn't have VAT, but keeping for future
    const taxAmount = subtotal * taxRate;
    const total = subtotal + taxAmount;

    // Generate unique invoice number
    const invoiceNumber = await this.generateInvoiceNumber();

    // Create line items
    const lineItems = [
      {
        description: `${plan.name_en} - ${subscription.billing_cycle} subscription`,
        quantity: 1,
        unit_price: unitPrice,
        total_price: unitPrice,
        period_start: billingPeriodStart,
        period_end: billingPeriodEnd,
      },
    ];

    // Set due date (typically 7 days from invoice creation)
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 7);

    const invoice = await this.invoiceModel.create({
      vendor_subscription_id: subscriptionId,
      vendor_id: subscription.vendor_id,
      plan_id: subscription.plan_id,
      amount_subtotal: subtotal,
      amount_tax: taxAmount,
      amount_discount: 0,
      amount_total: total,
      amount_paid: 0,
      currency: plan.currency,
      status: InvoiceStatus.OPEN,
      billing_period_start: billingPeriodStart,
      billing_period_end: billingPeriodEnd,
      due_date: dueDate,
      line_items: lineItems,
      invoice_number: invoiceNumber,
      created_by: createdBy,
      metadata: {
        subscriptionId,
        planName: plan.name_en,
        billingCycle: subscription.billing_cycle,
        autoGenerated: true,
      },
    });

    this.logger.log(
      `Generated invoice ${
        invoice.invoice_number
      } for subscription ${subscriptionId} (${billingPeriodStart.toISOString()} - ${billingPeriodEnd.toISOString()})`
    );

    return invoice;
  }

  /**
   * Create manual invoice
   */
  async createManualInvoice(
    createDto: CreateInvoiceDto,
    createdBy: string
  ): Promise<InvoiceDocument> {
    const {
      vendorSubscriptionId,
      vendorId,
      planId,
      billingPeriodStart,
      billingPeriodEnd,
      dueDate,
      lineItems = [],
      notes,
      metadata,
    } = createDto;

    // Validate vendor ID
    if (!Types.ObjectId.isValid(vendorId)) {
      throw new BadRequestException('Invalid vendor ID');
    }

    // Validate plan ID
    if (!Types.ObjectId.isValid(planId)) {
      throw new BadRequestException('Invalid plan ID');
    }

    const plan = await this.planModel.findById(planId);
    if (!plan) {
      throw new NotFoundException('Plan not found');
    }

    // Validate subscription if provided
    let subscription: VendorSubscriptionDocument | null = null;
    if (vendorSubscriptionId) {
      if (!Types.ObjectId.isValid(vendorSubscriptionId)) {
        throw new BadRequestException('Invalid subscription ID');
      }
      subscription = await this.subscriptionModel.findById(vendorSubscriptionId);
      if (!subscription) {
        throw new NotFoundException('Subscription not found');
      }
      if (subscription.vendor_id !== vendorId) {
        throw new BadRequestException('Subscription does not belong to specified vendor');
      }
    }

    // Calculate amounts from line items or use plan pricing
    let subtotal = 0;
    let finalLineItems = lineItems;

    if (lineItems.length > 0) {
      subtotal = lineItems.reduce((sum, item) => sum + item.totalPrice, 0);
    } else {
      // Use plan pricing as default
      const unitPrice = plan.monthly_price; // Default to monthly for manual invoices
      subtotal = unitPrice;
      finalLineItems = [
        {
          description: `${plan.name_en} - Manual invoice`,
          quantity: 1,
          unitPrice: unitPrice,
          totalPrice: unitPrice,
          periodStart: billingPeriodStart,
          periodEnd: billingPeriodEnd,
        },
      ];
    }

    const taxAmount = 0; // No tax in Kuwait
    const total = subtotal + taxAmount;

    // Generate unique invoice number
    const invoiceNumber = await this.generateInvoiceNumber();

    // Set due date (default to 7 days if not provided)
    const finalDueDate = dueDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invoice = await this.invoiceModel.create({
      vendor_subscription_id: vendorSubscriptionId,
      vendor_id: vendorId,
      plan_id: planId,
      amount_subtotal: subtotal,
      amount_tax: taxAmount,
      amount_discount: 0,
      amount_total: total,
      amount_paid: 0,
      currency: plan.currency,
      status: InvoiceStatus.OPEN,
      billing_period_start: billingPeriodStart,
      billing_period_end: billingPeriodEnd,
      due_date: finalDueDate,
      line_items: finalLineItems,
      invoice_number: invoiceNumber,
      notes,
      created_by: createdBy,
      metadata: {
        ...metadata,
        planName: plan.name_en,
        manualInvoice: true,
      },
    });

    this.logger.log(`Created manual invoice ${invoice.invoice_number} for vendor ${vendorId}`);

    return invoice;
  }

  /**
   * Update invoice status and payment tracking
   */
  async updateInvoiceStatus(
    invoiceId: string,
    status: InvoiceStatus,
    paymentDetails?: {
      amountPaid?: number;
      paymentMethod?: string;
      myfatoorahInvoiceId?: string;
      myfatoorahPaymentId?: string;
      paidAt?: Date;
    }
  ): Promise<InvoiceDocument> {
    if (!Types.ObjectId.isValid(invoiceId)) {
      throw new BadRequestException('Invalid invoice ID');
    }

    const invoice = await this.invoiceModel.findById(invoiceId);
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    const updateData: Record<string, unknown> = { status };

    // Handle payment-related updates
    if (paymentDetails) {
      if (paymentDetails.amountPaid !== undefined) {
        updateData.amount_paid = paymentDetails.amountPaid;
      }
      if (paymentDetails.paymentMethod) {
        updateData.payment_method = paymentDetails.paymentMethod;
      }
      if (paymentDetails.myfatoorahInvoiceId) {
        updateData.myfatoorah_invoice_id = paymentDetails.myfatoorahInvoiceId;
      }
      if (paymentDetails.myfatoorahPaymentId) {
        updateData.myfatoorah_payment_id = paymentDetails.myfatoorahPaymentId;
      }
      if (paymentDetails.paidAt) {
        updateData.paid_at = paymentDetails.paidAt;
      }
    }

    // Set paid_at timestamp for paid status
    if (status === InvoiceStatus.PAID && !updateData.paid_at) {
      updateData.paid_at = new Date();
    }

    // Set voided_at timestamp for void status
    if (status === InvoiceStatus.VOID) {
      updateData.voided_at = new Date();
    }

    const updatedInvoice = await this.invoiceModel.findByIdAndUpdate(
      invoiceId,
      { $set: updateData },
      { new: true }
    );

    this.logger.log(`Updated invoice ${invoice.invoice_number} status to ${status}`);

    return updatedInvoice!;
  }

  /**
   * Process refund with eligibility validation
   */
  async processRefund(
    invoiceId: string,
    refundDto: RefundDto,
    performedBy: string
  ): Promise<RefundResult> {
    if (!Types.ObjectId.isValid(invoiceId)) {
      throw new BadRequestException('Invalid invoice ID');
    }

    const invoice = await this.invoiceModel.findById(invoiceId);
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    // Validate refund eligibility
    await this.validateRefundEligibility(invoice, refundDto.amount);

    const refundAmount = refundDto.amount || invoice.amount_paid;

    // Process refund through MyFatoorah
    let refundResult: { Data?: { RefundId?: string; RefundStatus?: string } };
    try {
      refundResult = await this.myFatoorahService.makeRefund({
        invoiceId: invoice.myfatoorah_invoice_id,
        paymentId: invoice.myfatoorah_payment_id,
        amount: refundAmount,
        comment: refundDto.reason,
      });
    } catch (error) {
      this.logger.error(`Failed to process refund for invoice ${invoice.invoice_number}:`, error);
      throw new BadRequestException('Failed to process refund with payment gateway');
    }

    // Update invoice with refund information
    const currentRefunded = invoice.amount_refunded || 0;
    const newRefundedAmount = currentRefunded + refundAmount;

    let newStatus: InvoiceStatus;
    if (newRefundedAmount >= invoice.amount_total) {
      newStatus = InvoiceStatus.REFUNDED;
    } else {
      newStatus = InvoiceStatus.PARTIALLY_REFUNDED;
    }

    const updatedInvoice = await this.invoiceModel.findByIdAndUpdate(
      invoiceId,
      {
        $set: {
          amount_refunded: newRefundedAmount,
          status: newStatus,
        },
        $push: {
          'metadata.refunds': {
            amount: refundAmount,
            reason: refundDto.reason,
            refundId: refundResult.Data?.RefundId || `REF_${Date.now()}`,
            processedAt: new Date(),
            processedBy: performedBy,
          },
        },
      },
      { new: true }
    );

    this.logger.log(
      `Processed refund of ${refundAmount} ${invoice.currency} for invoice ${invoice.invoice_number}`
    );

    return {
      invoice: updatedInvoice!,
      refundAmount,
      refundId: refundResult.Data?.RefundId || `REF_${Date.now()}`,
      refundStatus: refundResult.Data?.RefundStatus || 'processed',
    };
  }

  /**
   * Generate PDF for invoice
   */
  async generateInvoicePDF(invoiceId: string): Promise<{ pdfUrl: string }> {
    if (!Types.ObjectId.isValid(invoiceId)) {
      throw new BadRequestException('Invalid invoice ID');
    }

    const invoice = await this.invoiceModel
      .findById(invoiceId)
      .populate('vendor_id', 'email profile')
      .populate('plan_id');

    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    // For now, we'll create a placeholder PDF URL
    // In a real implementation, you would:
    // 1. Generate PDF using a library like puppeteer or pdfkit
    // 2. Upload to S3 or similar storage
    // 3. Return the download URL

    const pdfUrl = `/api/invoices/${invoiceId}/download`;

    // Update invoice with PDF URL
    await this.invoiceModel.findByIdAndUpdate(invoiceId, {
      $set: { pdf_url: pdfUrl },
    });

    this.logger.log(`Generated PDF for invoice ${invoice.invoice_number}`);

    return { pdfUrl };
  }

  /**
   * Get invoices with filtering and pagination
   */
  async getInvoices(
    filters: InvoiceFilters = {},
    pagination: InvoicePagination = { page: 1, limit: 10 }
  ): Promise<{
    invoices: InvoiceDocument[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    const query: Record<string, unknown> = {};

    // Apply filters
    if (filters.vendorId) {
      if (!Types.ObjectId.isValid(filters.vendorId)) {
        throw new BadRequestException('Invalid vendor ID');
      }
      query.vendor_id = filters.vendorId;
    }

    if (filters.status) {
      query.status = filters.status;
    }

    if (filters.planId) {
      if (!Types.ObjectId.isValid(filters.planId)) {
        throw new BadRequestException('Invalid plan ID');
      }
      query.plan_id = filters.planId;
    }

    if (filters.dateFrom || filters.dateTo) {
      query.createdAt = {};
      if (filters.dateFrom) {
        (query.createdAt as Record<string, unknown>).$gte = filters.dateFrom;
      }
      if (filters.dateTo) {
        (query.createdAt as Record<string, unknown>).$lte = filters.dateTo;
      }
    }

    if (filters.amountMin !== undefined || filters.amountMax !== undefined) {
      query.amount_total = {};
      if (filters.amountMin !== undefined) {
        (query.amount_total as Record<string, unknown>).$gte = filters.amountMin;
      }
      if (filters.amountMax !== undefined) {
        (query.amount_total as Record<string, unknown>).$lte = filters.amountMax;
      }
    }

    // Setup pagination
    const page = Math.max(1, pagination.page);
    const limit = Math.min(100, Math.max(1, pagination.limit)); // Max 100 items per page
    const skip = (page - 1) * limit;

    // Setup sorting
    const sortBy = pagination.sortBy || 'createdAt';
    const sortOrder = pagination.sortOrder === 'asc' ? 1 : -1;
    const sort = { [sortBy]: sortOrder };

    // Execute queries
    const [invoices, total] = await Promise.all([
      this.invoiceModel
        .find(query)
        .populate('vendor_id', 'email profile')
        .populate('plan_id', 'name_en name_ar slug')
        .populate('vendor_subscription_id', 'status billing_cycle')
        .sort(sort as Record<string, 1 | -1>)
        .skip(skip)
        .limit(limit)
        .exec(),
      this.invoiceModel.countDocuments(query),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      invoices,
      total,
      page,
      totalPages,
    };
  }

  /**
   * Get invoice by ID
   */
  async getInvoiceById(invoiceId: string): Promise<InvoiceDocument> {
    if (!Types.ObjectId.isValid(invoiceId)) {
      throw new BadRequestException('Invalid invoice ID');
    }

    const invoice = await this.invoiceModel
      .findById(invoiceId)
      .populate('vendor_id', 'email profile')
      .populate('plan_id')
      .populate('vendor_subscription_id');

    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    return invoice;
  }

  /**
   * Get vendor's invoice history
   */
  async getVendorInvoices(
    vendorId: string,
    pagination: InvoicePagination = { page: 1, limit: 10 }
  ): Promise<{
    invoices: InvoiceDocument[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    return this.getInvoices({ vendorId }, pagination);
  }

  /**
   * Mark invoice as paid (for manual payment processing)
   */
  async markInvoiceAsPaid(
    invoiceId: string,
    paymentDetails: {
      amountPaid: number;
      paymentMethod: string;
      paidAt?: Date;
      notes?: string;
    },
    performedBy: string
  ): Promise<InvoiceDocument> {
    const invoice = await this.updateInvoiceStatus(invoiceId, InvoiceStatus.PAID, {
      amountPaid: paymentDetails.amountPaid,
      paymentMethod: paymentDetails.paymentMethod,
      paidAt: paymentDetails.paidAt || new Date(),
    });

    // Add payment notes to metadata
    if (paymentDetails.notes) {
      await this.invoiceModel.findByIdAndUpdate(invoiceId, {
        $set: {
          'metadata.manualPayment': {
            notes: paymentDetails.notes,
            processedBy: performedBy,
            processedAt: new Date(),
          },
        },
      });
    }

    return invoice;
  }

  /**
   * Void an invoice
   */
  async voidInvoice(invoiceId: string, reason: string): Promise<InvoiceDocument> {
    const invoice = await this.invoiceModel.findById(invoiceId);
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    if (invoice.status === InvoiceStatus.PAID) {
      throw new BadRequestException('Cannot void a paid invoice. Use refund instead.');
    }

    if (invoice.status === InvoiceStatus.VOID) {
      throw new BadRequestException('Invoice is already voided');
    }

    const updatedInvoice = await this.invoiceModel.findByIdAndUpdate(
      invoiceId,
      {
        $set: {
          status: InvoiceStatus.VOID,
          voided_at: new Date(),
          'metadata.voidReason': reason,
        },
      },
      { new: true }
    );

    this.logger.log(`Voided invoice ${invoice.invoice_number}: ${reason}`);

    return updatedInvoice!;
  }

  /**
   * Get overdue invoices
   */
  async getOverdueInvoices(): Promise<InvoiceDocument[]> {
    const now = new Date();

    return this.invoiceModel
      .find({
        status: InvoiceStatus.OPEN,
        due_date: { $lt: now },
      })
      .populate('vendor_id', 'email profile')
      .populate('plan_id', 'name_en name_ar')
      .populate('vendor_subscription_id')
      .sort({ due_date: 1 })
      .exec();
  }

  /**
   * Generate unique invoice number
   */
  private async generateInvoiceNumber(): Promise<string> {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');

    // Find the last invoice number for this month
    const lastInvoice = await this.invoiceModel
      .findOne({
        invoice_number: { $regex: `^INV-${year}${month}-` },
      })
      .sort({ invoice_number: -1 })
      .exec();

    let sequence = 1;
    if (lastInvoice) {
      const lastSequence = parseInt(lastInvoice.invoice_number.split('-')[2]);
      sequence = lastSequence + 1;
    }

    return `INV-${year}${month}-${String(sequence).padStart(4, '0')}`;
  }

  /**
   * Validate refund eligibility
   */
  private async validateRefundEligibility(
    invoice: InvoiceDocument,
    refundAmount?: number
  ): Promise<void> {
    // Check if invoice is paid
    if (
      invoice.status !== InvoiceStatus.PAID &&
      invoice.status !== InvoiceStatus.PARTIALLY_REFUNDED
    ) {
      throw new BadRequestException('Can only refund paid or partially refunded invoices');
    }

    // Check if invoice has payment information
    if (!invoice.myfatoorah_invoice_id && !invoice.myfatoorah_payment_id) {
      throw new BadRequestException('Invoice missing payment gateway information for refund');
    }

    // Check refund amount
    const currentRefunded = invoice.amount_refunded || 0;
    const maxRefundable = invoice.amount_paid - currentRefunded;

    if (refundAmount && refundAmount > maxRefundable) {
      throw new BadRequestException(
        `Refund amount (${refundAmount}) exceeds refundable amount (${maxRefundable})`
      );
    }

    // Check refund time limit (30 days)
    if (invoice.paid_at) {
      const daysSincePaid = (Date.now() - invoice.paid_at.getTime()) / (1000 * 60 * 60 * 24);
      if (daysSincePaid > 30) {
        throw new BadRequestException('Refund period has expired (30 days limit)');
      }
    }
  }
}
