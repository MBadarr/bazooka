import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Query,
  Body,
  UseGuards,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AdminGuard } from '../../auth/admin.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { InvoicesService } from '../services/invoices.service';
import { BillingProcessorService } from '../services/billing-processor.service';
import {
  InvoiceQueryDto,
  CreateManualInvoiceDto,
  ProcessRefundDto,
  MarkInvoicePaidDto,
  InvoiceResponseDto,
  InvoiceListResponseDto,
  RefundResponseDto,
} from '../dto';

@ApiTags('Admin - Invoice Management')
@Controller('admin/invoices')
@UseGuards(JwtAuthGuard, AdminGuard)
@ApiBearerAuth()
export class AdminInvoicesController {
  constructor(
    private readonly invoicesService: InvoicesService,
    private readonly billingProcessorService: BillingProcessorService
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get all invoices with filtering and pagination' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Invoices retrieved successfully',
    type: InvoiceListResponseDto,
  })
  @ResponseMessage('Invoices retrieved successfully')
  async getInvoices(@Query() query: InvoiceQueryDto): Promise<InvoiceListResponseDto> {
    const filters = {
      vendorId: query.vendorId,
      status: query.status,
      dateFrom: query.dateFrom ? new Date(query.dateFrom) : undefined,
      dateTo: query.dateTo ? new Date(query.dateTo) : undefined,
      planId: query.planId,
      amountMin: query.amountMin,
      amountMax: query.amountMax,
    };

    const pagination = {
      page: query.page || 1,
      limit: query.limit || 10,
      sortBy: query.sortBy || 'createdAt',
      sortOrder: query.sortOrder || 'desc',
    };

    const result = await this.invoicesService.getInvoices(filters, pagination);

    return {
      invoices: result.invoices.map(this.transformInvoiceResponse),
      total: result.total,
      page: result.page,
      totalPages: result.totalPages,
      limit: pagination.limit,
    };
  }

  @Get('overdue')
  @ApiOperation({ summary: 'Get all overdue invoices' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Overdue invoices retrieved successfully',
    type: [InvoiceResponseDto],
  })
  @ResponseMessage('Overdue invoices retrieved successfully')
  async getOverdueInvoices(): Promise<InvoiceResponseDto[]> {
    const invoices = await this.invoicesService.getOverdueInvoices();
    return invoices.map(this.transformInvoiceResponse);
  }

  @Get('statistics')
  @ApiOperation({ summary: 'Get billing statistics' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Billing statistics retrieved successfully',
  })
  @ApiQuery({ name: 'dateFrom', required: false, description: 'Start date for statistics' })
  @ApiQuery({ name: 'dateTo', required: false, description: 'End date for statistics' })
  @ResponseMessage('Billing statistics retrieved successfully')
  async getBillingStatistics(
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string
  ): Promise<any> {
    const fromDate = dateFrom ? new Date(dateFrom) : undefined;
    const toDate = dateTo ? new Date(dateTo) : undefined;

    return this.billingProcessorService.getBillingStatistics(fromDate, toDate);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get invoice by ID' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Invoice retrieved successfully',
    type: InvoiceResponseDto,
  })
  @ResponseMessage('Invoice retrieved successfully')
  async getInvoiceById(@Param('id') id: string): Promise<InvoiceResponseDto> {
    const invoice = await this.invoicesService.getInvoiceById(id);
    return this.transformInvoiceResponse(invoice);
  }

  @Post('manual')
  @ApiOperation({ summary: 'Create a manual invoice' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Manual invoice created successfully',
    type: InvoiceResponseDto,
  })
  @ResponseMessage('Manual invoice created successfully')
  async createManualInvoice(
    @Body() createDto: CreateManualInvoiceDto
  ): Promise<InvoiceResponseDto> {
    const lineItems = createDto.lineItems?.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: item.totalPrice,
      periodStart: item.periodStart ? new Date(item.periodStart) : undefined,
      periodEnd: item.periodEnd ? new Date(item.periodEnd) : undefined,
    }));

    const invoice = await this.invoicesService.createManualInvoice(
      {
        vendorSubscriptionId: createDto.vendorSubscriptionId,
        vendorId: createDto.vendorId,
        planId: createDto.planId,
        billingPeriodStart: new Date(createDto.billingPeriodStart),
        billingPeriodEnd: new Date(createDto.billingPeriodEnd),
        dueDate: createDto.dueDate ? new Date(createDto.dueDate) : undefined,
        lineItems,
        notes: createDto.notes,
        metadata: createDto.metadata,
      },
      'admin' // TODO: Get actual admin user ID from JWT token
    );

    return this.transformInvoiceResponse(invoice);
  }

  @Put(':id/mark-paid')
  @ApiOperation({ summary: 'Mark invoice as paid manually' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Invoice marked as paid successfully',
    type: InvoiceResponseDto,
  })
  @ResponseMessage('Invoice marked as paid successfully')
  async markInvoiceAsPaid(
    @Param('id') id: string,
    @Body() markPaidDto: MarkInvoicePaidDto
  ): Promise<InvoiceResponseDto> {
    const invoice = await this.invoicesService.markInvoiceAsPaid(
      id,
      {
        amountPaid: markPaidDto.amountPaid,
        paymentMethod: markPaidDto.paymentMethod,
        paidAt: markPaidDto.paidAt ? new Date(markPaidDto.paidAt) : undefined,
        notes: markPaidDto.notes,
      },
      'admin' // In a real app, this would come from the authenticated user
    );

    return this.transformInvoiceResponse(invoice);
  }

  @Post(':id/refund')
  @ApiOperation({ summary: 'Process refund for an invoice' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Refund processed successfully',
    type: RefundResponseDto,
  })
  @ResponseMessage('Refund processed successfully')
  async processRefund(
    @Param('id') id: string,
    @Body() refundDto: ProcessRefundDto
  ): Promise<RefundResponseDto> {
    const result = await this.invoicesService.processRefund(
      id,
      {
        amount: refundDto.amount,
        reason: refundDto.reason,
        refundToOriginalPayment: refundDto.refundToOriginalPayment,
      },
      'admin' // In a real app, this would come from the authenticated user
    );

    return {
      invoice: this.transformInvoiceResponse(result.invoice),
      refundAmount: result.refundAmount,
      refundId: result.refundId,
      refundStatus: result.refundStatus,
    };
  }

  @Put(':id/void')
  @ApiOperation({ summary: 'Void an invoice' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Invoice voided successfully',
    type: InvoiceResponseDto,
  })
  @ResponseMessage('Invoice voided successfully')
  async voidInvoice(
    @Param('id') id: string,
    @Body('reason') reason: string
  ): Promise<InvoiceResponseDto> {
    const invoice = await this.invoicesService.voidInvoice(id, reason);
    return this.transformInvoiceResponse(invoice);
  }

  @Get(':id/pdf')
  @ApiOperation({ summary: 'Generate and download invoice PDF' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Invoice PDF generated successfully',
  })
  async downloadInvoicePDF(@Param('id') id: string): Promise<{ pdfUrl: string }> {
    const result = await this.invoicesService.generateInvoicePDF(id);

    // In a real implementation, you would:
    // 1. Generate the actual PDF
    // 2. Return it as a StreamableFile or redirect to the PDF URL
    // For now, we'll just return the PDF URL

    return result;
  }

  @Post('billing/trigger-daily')
  @ApiOperation({ summary: 'Manually trigger daily billing processor' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Daily billing triggered successfully',
  })
  @ResponseMessage('Daily billing triggered successfully')
  async triggerDailyBilling(): Promise<any> {
    return this.billingProcessorService.processDailyBilling();
  }

  @Post('billing/trigger-retries')
  @ApiOperation({ summary: 'Manually trigger payment retry processor' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment retries triggered successfully',
  })
  @ResponseMessage('Payment retries triggered successfully')
  async triggerPaymentRetries(): Promise<any> {
    return this.billingProcessorService.processPaymentRetries();
  }

  @Post('billing/trigger-trial-expirations')
  @ApiOperation({ summary: 'Manually trigger trial expiration processor' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Trial expirations triggered successfully',
  })
  @ResponseMessage('Trial expirations triggered successfully')
  async triggerTrialExpirations(): Promise<any> {
    return this.billingProcessorService.processTrialExpirations();
  }

  /**
   * Transform invoice document to response DTO
   */
  private transformInvoiceResponse(invoice: any): InvoiceResponseDto {
    return {
      id: invoice._id?.toString() || invoice.id,
      invoice_number: invoice.invoice_number,
      vendor_subscription_id: invoice.vendor_subscription_id?.toString(),
      vendor_id: invoice.vendor_id?.toString(),
      plan_id: invoice.plan_id?.toString(),
      amount_subtotal: invoice.amount_subtotal,
      amount_tax: invoice.amount_tax,
      amount_discount: invoice.amount_discount,
      amount_total: invoice.amount_total,
      amount_paid: invoice.amount_paid,
      amount_refunded: invoice.amount_refunded,
      currency: invoice.currency,
      status: invoice.status,
      billing_period_start: invoice.billing_period_start,
      billing_period_end: invoice.billing_period_end,
      due_date: invoice.due_date,
      paid_at: invoice.paid_at,
      voided_at: invoice.voided_at,
      myfatoorah_invoice_id: invoice.myfatoorah_invoice_id,
      myfatoorah_payment_id: invoice.myfatoorah_payment_id,
      pdf_url: invoice.pdf_url,
      payment_method: invoice.payment_method,
      line_items: invoice.line_items || [],
      notes: invoice.notes,
      metadata: invoice.metadata,
      created_by: invoice.created_by?.toString(),
      updated_by: invoice.updated_by?.toString(),
      createdAt: invoice.createdAt,
      updatedAt: invoice.updatedAt,
      is_overdue: invoice.is_overdue,
      amount_remaining: invoice.amount_remaining,
    };
  }
}
