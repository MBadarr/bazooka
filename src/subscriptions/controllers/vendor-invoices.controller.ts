import { Controller, Get, Param, Query, UseGuards, HttpStatus, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { VendorGuard } from '../../auth/vendor.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { InvoicesService } from '../services/invoices.service';
import { InvoiceQueryDto, InvoiceResponseDto, InvoiceListResponseDto } from '../dto';

@ApiTags('Vendor - Invoice Management')
@Controller('vendor/invoices')
@UseGuards(JwtAuthGuard, VendorGuard)
@ApiBearerAuth()
export class VendorInvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @Get()
  @ApiOperation({ summary: 'Get vendor invoices with pagination' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Vendor invoices retrieved successfully',
    type: InvoiceListResponseDto,
  })
  @ResponseMessage('Invoices retrieved successfully')
  async getVendorInvoices(
    @Req() req: Request,
    @Query() query: InvoiceQueryDto
  ): Promise<InvoiceListResponseDto> {
    const vendorId = (req.user as any)?.id; // Extract vendor ID from JWT token

    const pagination = {
      page: query.page || 1,
      limit: query.limit || 10,
      sortBy: query.sortBy || 'createdAt',
      sortOrder: query.sortOrder || 'desc',
    };

    const result = await this.invoicesService.getVendorInvoices(vendorId, pagination);

    return {
      invoices: result.invoices.map(this.transformInvoiceResponse),
      total: result.total,
      page: result.page,
      totalPages: result.totalPages,
      limit: pagination.limit,
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get specific invoice by ID' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Invoice retrieved successfully',
    type: InvoiceResponseDto,
  })
  @ResponseMessage('Invoice retrieved successfully')
  async getInvoiceById(@Req() req: Request, @Param('id') id: string): Promise<InvoiceResponseDto> {
    const vendorId = (req.user as any)?.id;
    const invoice = await this.invoicesService.getInvoiceById(id);

    // Ensure vendor can only access their own invoices
    if (invoice.vendor_id.toString() !== vendorId) {
      throw new Error('Access denied: Invoice does not belong to this vendor');
    }

    return this.transformInvoiceResponse(invoice);
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Download invoice PDF' })
  @ApiParam({ name: 'id', description: 'Invoice ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Invoice PDF download initiated',
  })
  async downloadInvoicePDF(
    @Req() req: Request,
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response
  ): Promise<{ pdfUrl: string }> {
    const vendorId = (req.user as any)?.id;
    const invoice = await this.invoicesService.getInvoiceById(id);

    // Ensure vendor can only download their own invoices
    if (invoice.vendor_id.toString() !== vendorId) {
      throw new Error('Access denied: Invoice does not belong to this vendor');
    }

    const result = await this.invoicesService.generateInvoicePDF(id);

    // In a real implementation, you would:
    // 1. Generate the actual PDF
    // 2. Set appropriate headers for file download
    // 3. Return the PDF as a stream or redirect to the PDF URL

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="invoice-${invoice.invoice_number}.pdf"`
    );

    return result;
  }

  @Get('summary/statistics')
  @ApiOperation({ summary: 'Get vendor invoice statistics' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Invoice statistics retrieved successfully',
  })
  @ResponseMessage('Invoice statistics retrieved successfully')
  async getInvoiceStatistics(@Req() req: Request): Promise<{
    totalInvoices: number;
    paidInvoices: number;
    overdueInvoices: number;
    totalAmountPaid: number;
    totalAmountOutstanding: number;
    averageInvoiceAmount: number;
  }> {
    const vendorId = (req.user as any)?.id;

    // Get all vendor invoices for statistics
    const allInvoices = await this.invoicesService.getVendorInvoices(vendorId, {
      page: 1,
      limit: 1000, // Get a large number for statistics
    });

    const invoices = allInvoices.invoices;
    const now = new Date();

    const statistics = {
      totalInvoices: invoices.length,
      paidInvoices: invoices.filter((inv) => inv.status === 'paid').length,
      overdueInvoices: invoices.filter(
        (inv) => inv.status === 'open' && new Date(inv.due_date) < now
      ).length,
      totalAmountPaid: invoices
        .filter((inv) => inv.status === 'paid')
        .reduce((sum, inv) => sum + inv.amount_paid, 0),
      totalAmountOutstanding: invoices
        .filter((inv) => inv.status === 'open')
        .reduce((sum, inv) => sum + (inv.amount_total - inv.amount_paid), 0),
      averageInvoiceAmount:
        invoices.length > 0
          ? invoices.reduce((sum, inv) => sum + inv.amount_total, 0) / invoices.length
          : 0,
    };

    return statistics;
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
