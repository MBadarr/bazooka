import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UsePipes,
  ValidationPipe,
  Param,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiHeader,
  ApiConsumes,
  ApiOkResponse,
} from '@nestjs/swagger';
import { MyFatoorahService } from './myfatoorah.service';
import { ExecutePaymentDto } from './dto';
import { MakeRefundDto, RefundStatusQueryDto } from './dto';
import { CreatePaymentFromOrderDto } from './dto/create-payment-from-order.dto';
import { RetryPaymentDto } from './dto/retry-payment.dto';
import { CoerceExecutePaymentPipe } from './pipes/coerce-execute-payment.pipe';
import { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { Types } from 'mongoose';
import { PaymentStatus } from './schemas';

@ApiTags('Payments / MyFatoorah')
@Controller('payments')
export class MyFatoorahController {
  constructor(private readonly myfService: MyFatoorahService) {}

  @Get('methods')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List enabled payment methods and fees (InitiatePayment)' })
  @ApiQuery({ name: 'amount', required: true, type: Number })
  @ApiQuery({ name: 'currency', required: false, type: String, example: 'KWD' })
  async getMethods(@Query('amount') amount: number, @Query('currency') currency = 'KWD') {
    return this.myfService.initiatePayment(Number(amount), currency);
  }

  @Post('checkout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create an invoice and get redirect URL (ExecutePayment)' })
  @ApiBody({ type: ExecutePaymentDto })
  @ApiOkResponse({
    description: 'Invoice created; redirect client to PaymentURL to complete payment',
    schema: {
      type: 'object',
      properties: {
        message: { type: 'string', example: 'Invoice created, redirect to PaymentURL' },
        invoiceId: { type: 'string', example: '123456' },
        paymentId: { type: 'string', nullable: true, example: '987654' },
        redirectUrl: {
          type: 'string',
          example: 'https://api.myfatoorah.com/v2/ExecutePayment?paymentURL=...',
        },
      },
    },
  })
  @UsePipes(
    new CoerceExecutePaymentPipe(),
    new ValidationPipe({
      whitelist: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    })
  )
  async checkout(@Body() dto: ExecutePaymentDto, @Req() req: any) {
    // Default customerId from authenticated user if not provided in body
    if (!dto.customerId) {
      const userId = req?.user?.userId || req?.user?._id || req?.user?.sub || req?.user?.id;
      if (userId) dto.customerId = String(userId);
    }
    const res = await this.myfService.executePayment(dto as any);
    return {
      message: 'Invoice created, redirect to PaymentURL',
      invoiceId: res.invoiceId,
      paymentId: res.paymentId,
      redirectUrl: res.redirectUrl,
    };
  }

  @Get('callback')
  @ApiOperation({
    summary:
      'Success callback URL. Fetches payment from payments table based on InvoiceId and updates it.',
    // })
    // @ApiQuery({
    //   name: 'InvoiceId',
    //   required: true,
    //   description: 'MyFatoorah InvoiceId to fetch and update payment record',
  })
  @ApiQuery({
    name: 'paymentId',
    required: false,
    description: 'MyFatoorah paymentId returned to the browser on redirect',
  })
  async callback(@Query('paymentId') paymentId: string, @Res() res: Response) {
    // Fetch payment status from MyFatoorah
    const status = await this.myfService.getPaymentStatus({ paymentId });
    const invoiceId = status?.Data?.InvoiceId ? String(status.Data.InvoiceId) : '';
    const invoiceStatus = status?.Data?.InvoiceStatus ? String(status.Data.InvoiceStatus) : 'Paid';
    console.log('Payment status from callback:', status);

    // Find payment record by invoiceId
    const payment = await this.myfService.findPaymentByInvoiceId(invoiceId);
    if (!payment) {
      throw new BadRequestException('Payment record not found for the provided InvoiceId');
    }

    // Map MyFatoorah status to our payment status
    const statusMap: Record<string, PaymentStatus> = {
      Pending: PaymentStatus.PENDING,
      Paid: PaymentStatus.SUCCESS,
      PaidPartial: PaymentStatus.PARTIALLY_REFUNDED,
      Failed: PaymentStatus.FAILED,
      Cancelled: PaymentStatus.CANCELLED,
      Refunded: PaymentStatus.REFUNDED,
      Expired: PaymentStatus.FAILED,
    };

    const newStatus = statusMap[invoiceStatus] || PaymentStatus.PENDING;

    // Update payment record with comprehensive MyFatoorah data
    await this.myfService.updatePaymentFromCallback(payment._id, status, newStatus);

    // Check if this is a loyalty points purchase payment
    const isLoyaltyPointsPurchase = 
      invoiceStatus === 'Paid' && 
      status?.Data?.UserDefinedField === 'buy-loyalty-points';

    // Check if user is a client and set redirect URL accordingly
    let isClient = false;
    if (invoiceId) {
      try {
        const payment = await this.myfService.findPaymentByInvoiceId(invoiceId);
        if (payment?.customerId) {
          const userRole = await this.myfService.getUserRole(String(payment.customerId));
          isClient = userRole === 'client';
        }
      } catch (err) {
        // If we can't determine role, fall back to default behavior
      }
    }

    // Set redirect base dynamically based on payment type and user role
    let redirectBase: string;
    if (isLoyaltyPointsPurchase && isClient) {
      redirectBase = process.env.BUZOKU_ECOMM_LOYALTY_POINTS_PAYMENT_SUCCESS || 'http://localhost:3000/loyalty-purchase/payments-page?paymentStatus=true';
    } else if (isClient) {
      redirectBase = process.env.BUZOKU_ECOMM_PAYMENT_SUCCESS || 'http://localhost:3000/payments-page?paymentStatus=true';
    } else {
      redirectBase = process.env.PAYMENT_SUCCESS_REDIRECT || '';
    }
    
    const url = redirectBase ? new URL(redirectBase) : null;

    if (url && !isClient) {
      if (invoiceId) url.searchParams.set('invoiceId', invoiceId);
      if (invoiceStatus) url.searchParams.set('status', invoiceStatus);
    }

    const target = url?.toString();
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Payment Success</title>
  ${target ? `<meta http-equiv="refresh" content="2;url=${target}">` : ''}
  <style>
    body{font-family:system-ui,-apple-system,Segoe UI,Roboto,Ubuntu,Cantarell,Noto Sans,sans-serif;line-height:1.4;padding:24px;background:#f7fafc;color:#1a202c}
    .card{max-width:720px;margin:40px auto;background:#fff;border-radius:12px;box-shadow:0 4px 16px rgba(0,0,0,.08);padding:24px}
    .ok{color:#0f766e}
    .muted{color:#64748b}
    .btn{display:inline-block;margin-top:16px;padding:10px 16px;border-radius:8px;background:#0ea5e9;color:#fff;text-decoration:none}
    code{background:#f1f5f9;padding:2px 6px;border-radius:6px}
  </style>
</head>
<body>
  <div class="card">
    <h1 class="ok">Payment received</h1>
    <p class="muted">We verified your payment with the provider.</p>
    <ul>
      ${invoiceId ? `<li>InvoiceId: <code>${invoiceId}</code></li>` : ''}
      ${invoiceStatus ? `<li>Status: <code>${invoiceStatus}</code></li>` : ''}
    </ul>
    ${target ? `<a class="btn" href="${target}">Continue</a>` : ''}
  </div>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(HttpStatus.OK).send(html);
  }

  @Get('error')
  @ApiOperation({
    summary: 'Error/Cancel callback URL — also verifies status if paymentId present.',
  })
  @ApiQuery({
    name: 'paymentId',
    required: false,
    description: 'MyFatoorah paymentId returned to the browser on redirect',
  })
  async error(@Query('paymentId') paymentId: string, @Res() res: Response) {
    const status = paymentId ? await this.myfService.getPaymentStatus({ paymentId }) : null;
    const invoiceId = status?.Data?.InvoiceId ? String(status.Data.InvoiceId) : '';
    const invoiceStatus = status?.Data?.InvoiceStatus
      ? String(status.Data.InvoiceStatus)
      : 'Failed';

    const isLoyaltyPointsPurchase = 
      invoiceStatus === 'Failed' && 
      status?.Data?.UserDefinedField === 'buy-loyalty-points';

    // Check if user is a client and set redirect URL accordingly
    let isClient = false;
    if (invoiceId) {
      try {
        const payment = await this.myfService.findPaymentByInvoiceId(invoiceId);
        if (payment?.customerId) {
          const userRole = await this.myfService.getUserRole(String(payment.customerId));
          isClient = userRole === 'client';
        }
      } catch (err) {
        // If we can't determine role, fall back to default behavior
      }
    }

    // Set redirect base dynamically based on user role
    let redirectBase: string;
    if (isLoyaltyPointsPurchase && isClient) {
      redirectBase = process.env.BUZOKU_ECOMM_LOYALTY_POINTS_PAYMENT_FAILED || 'http://localhost:3000/loyalty-purchase/payments-page?paymentStatus=false';
    } else if (isClient) {
      redirectBase = process.env.BUZOKU_ECOMM_PAYMENT_ERROR || 'http://localhost:3000/payments-page?paymentStatus=false';
    } else {
      redirectBase = process.env.PAYMENT_ERROR_REDIRECT || '';
    }

    // Build redirect URL with query parameters
    const url = redirectBase ? new URL(redirectBase) : null;
    if (url && !isClient) {
      // Only add invoice details for non-client users
      if (invoiceId) url.searchParams.set('invoiceId', invoiceId);
      url.searchParams.set('status', invoiceStatus || 'Failed');
    }

    const target = url?.toString();
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Payment Error</title>
  ${target ? `<meta http-equiv=\"refresh\" content=\"3;url=${target}\">` : ''}
  <style>
    body{font-family:system-ui,-apple-system,Segoe UI,Roboto,Ubuntu,Cantarell,Noto Sans,sans-serif;line-height:1.4;padding:24px;background:#fff7f7;color:#7f1d1d}
    .card{max-width:720px;margin:40px auto;background:#fff;border-radius:12px;box-shadow:0 4px 16px rgba(0,0,0,.08);padding:24px;border:1px solid #fecaca}
    .btn{display:inline-block;margin-top:16px;padding:10px 16px;border-radius:8px;background:#ef4444;color:#fff;text-decoration:none}
    code{background:#fef2f2;padding:2px 6px;border-radius:6px}
  </style>
</head>
<body>
  <div class="card">
    <h1>Payment not completed</h1>
    <p>We could not confirm your payment. You can retry from your orders page.</p>
    <ul>
      ${invoiceId ? `<li>InvoiceId: <code>${invoiceId}</code></li>` : ''}
      ${invoiceStatus ? `<li>Status: <code>${invoiceStatus}</code></li>` : ''}
    </ul>
    ${target ? `<a class="btn" href="${target}">Back to checkout</a>` : ''}
  </div>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(HttpStatus.OK).send(html);
  }

  @Post('webhook')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Webhook endpoint for MyFatoorah events. Verifies signature and processes idempotently.',
  })
  @ApiHeader({
    name: 'x-myfatoorah-signature',
    description:
      'HMAC SHA-256 signature of the raw JSON body. Header name configurable via MYFATOORAH_WEBHOOK_SIGNATURE_HEADER.',
    required: true,
  })
  @ApiConsumes('application/json')
  @ApiOkResponse({
    description: 'Webhook accepted for processing',
    schema: { type: 'object', properties: { ok: { type: 'boolean', example: true } } },
  })
  async webhook(@Req() req: Request, @Headers() headers: Record<string, any>) {
    // Ensure rawBuffer is always a Buffer (main.ts sets req.rawBody = Buffer)
    const maybeRaw = (req as any).rawBody;
    const rawBuffer: Buffer =
      maybeRaw && Buffer.isBuffer(maybeRaw)
        ? maybeRaw
        : Buffer.from(
            typeof maybeRaw === 'string' ? maybeRaw : JSON.stringify(req.body || {}),
            'utf8'
          );

    // 1) Verify using the exact raw bytes (Buffer)
    const valid = this.myfService.verifyWebhookSignature(rawBuffer, headers as any);

    // 2) Parse JSON from the raw bytes for processing/recording (safe parse)
    let parsedBody: any = undefined;
    try {
      parsedBody = JSON.parse(rawBuffer.toString('utf8'));
    } catch (e) {
      // fallback to req.body (may be undefined) if raw isn't valid JSON
      parsedBody = (req as any).body ?? {};
    }

    // 3) Record the webhook attempt (always) - include raw Buffer and parsed body
    const record = await this.myfService.recordWebhookEvent(rawBuffer, parsedBody, headers);

    // 4) If valid and not already processed, best-effort sync
    if (valid && !record?.alreadyProcessed) {
      const invoiceId =
        parsedBody?.Data?.InvoiceId ?? parsedBody?.InvoiceId ?? parsedBody?.invoiceId;
      const paymentId =
        parsedBody?.Data?.PaymentId ?? parsedBody?.PaymentId ?? parsedBody?.paymentId;

      if (invoiceId || paymentId) {
        try {
          // Don't let failures bubble up to the webhook caller
          await this.myfService.getPaymentStatus({ invoiceId, paymentId });
        } catch (err) {
          // log if you want; swallow to avoid 5xx to provider
        }
      }
    }
    return { ok: true };
  }

  @Post('refund')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Make a refund (partial/full)' })
  async makeRefund(@Body() dto: MakeRefundDto) {
    const res = await this.myfService.makeRefund(dto);
    return { message: 'Refund initiated', data: res };
  }

  @Get('refund-status')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get refund status' })
  async refundStatus(@Query() query: RefundStatusQueryDto) {
    return this.myfService.getRefundStatus(query);
  }

  @Get('status')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get payment status (server-to-server verification)' })
  @ApiQuery({ name: 'invoiceId', required: false })
  @ApiQuery({ name: 'paymentId', required: false })
  async paymentStatus(
    @Query('invoiceId') invoiceId?: string,
    @Query('paymentId') paymentId?: string
  ) {
    return this.myfService.getPaymentStatus({ invoiceId, paymentId });
  }

  @Post('order/:orderId/payment')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create payment from order' })
  @ApiBody({ type: CreatePaymentFromOrderDto })
  @ApiOkResponse({
    description: 'Payment created from order',
    schema: {
      type: 'object',
      properties: {
        message: { type: 'string', example: 'Payment created from order successfully' },
        invoiceId: { type: 'string', example: '123456' },
        paymentId: { type: 'string', nullable: true, example: '987654' },
        redirectUrl: {
          type: 'string',
          example: 'https://api.myfatoorah.com/v2/ExecutePayment?paymentURL=...',
        },
        payment: { type: 'object' },
      },
    },
  })
  @ResponseMessage('Payment created from order successfully')
  async createPaymentFromOrder(
    @Param('orderId') orderId: string,
    @Body() options: CreatePaymentFromOrderDto
  ) {
    if (!Types.ObjectId.isValid(orderId)) {
      throw new BadRequestException('Invalid order ID');
    }

    const result = await this.myfService.createPaymentFromOrder(orderId, options);
    return {
      message: 'Payment created from order successfully',
      invoiceId: result.invoiceId,
      paymentId: result.paymentId,
      redirectUrl: result.redirectUrl,
      payment: result.payment,
    };
  }

  @Post('payment/:paymentId/retry')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retry failed payment' })
  @ApiBody({ type: RetryPaymentDto })
  @ApiOkResponse({
    description: 'Payment retry initiated',
    schema: {
      type: 'object',
      properties: {
        message: { type: 'string', example: 'Payment retry initiated successfully' },
        invoiceId: { type: 'string', example: '123456' },
        paymentId: { type: 'string', nullable: true, example: '987654' },
        redirectUrl: {
          type: 'string',
          example: 'https://api.myfatoorah.com/v2/ExecutePayment?paymentURL=...',
        },
        attempt: { type: 'object' },
      },
    },
  })
  @ResponseMessage('Payment retry initiated successfully')
  async retryPayment(@Param('paymentId') paymentId: string, @Body() options: RetryPaymentDto) {
    if (!Types.ObjectId.isValid(paymentId)) {
      throw new BadRequestException('Invalid payment ID');
    }

    const result = await this.myfService.retryPayment(new Types.ObjectId(paymentId), options);
    return {
      message: 'Payment retry initiated successfully',
      invoiceId: result.invoiceId,
      paymentId: result.paymentId,
      redirectUrl: result.redirectUrl,
      attempt: result.attempt,
    };
  }

  @Post('payment/:paymentId/reconcile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reconcile payment status with gateway' })
  @ApiOkResponse({
    description: 'Reconciliation performed',
    schema: {
      type: 'object',
      properties: {
        message: { type: 'string', example: 'Payment reconciliation completed' },
        reconciled: { type: 'boolean', example: true },
        discrepancies: { type: 'array', items: { type: 'string' } },
        payment: { type: 'object' },
        gatewayStatus: { type: 'object' },
      },
    },
  })
  @ResponseMessage('Payment reconciliation completed')
  async reconcilePayment(@Param('paymentId') paymentId: string) {
    if (!Types.ObjectId.isValid(paymentId)) {
      throw new BadRequestException('Invalid payment ID');
    }

    const result = await this.myfService.reconcilePayment(new Types.ObjectId(paymentId));
    return {
      message: 'Payment reconciliation completed',
      reconciled: result.reconciled,
      discrepancies: result.discrepancies,
      payment: result.payment,
      gatewayStatus: result.gatewayStatus,
    };
  }

  @Get('customer/:customerId/history')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get customer payment history' })
  @ApiQuery({ name: 'status', required: false, enum: PaymentStatus })
  @ApiQuery({ name: 'dateFrom', required: false, type: Date })
  @ApiQuery({ name: 'dateTo', required: false, type: Date })
  @ApiQuery({ name: 'orderId', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ResponseMessage('Customer payment history retrieved successfully')
  async getCustomerPaymentHistory(
    @Param('customerId') customerId: string,
    @Query('status') status?: PaymentStatus,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('orderId') orderId?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number
  ) {
    if (!Types.ObjectId.isValid(customerId)) {
      throw new BadRequestException('Invalid customer ID');
    }

    const filters: any = {};
    if (status) filters.status = status;
    if (dateFrom) filters.dateFrom = new Date(dateFrom);
    if (dateTo) filters.dateTo = new Date(dateTo);
    if (orderId) {
      if (!Types.ObjectId.isValid(orderId)) {
        throw new BadRequestException('Invalid order ID');
      }
      filters.orderId = orderId;
    }

    const pagination = {
      page: page || 1,
      limit: limit || 10,
    };

    return this.myfService.getCustomerPaymentHistory(customerId, filters, pagination);
  }

  @Get('vendor/:vendorId/history')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get vendor payment history' })
  @ApiQuery({ name: 'status', required: false, enum: PaymentStatus })
  @ApiQuery({ name: 'dateFrom', required: false, type: Date })
  @ApiQuery({ name: 'dateTo', required: false, type: Date })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ResponseMessage('Vendor payment history retrieved successfully')
  async getVendorPaymentHistory(
    @Param('vendorId') vendorId: string,
    @Query('status') status?: PaymentStatus,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number
  ) {
    if (!Types.ObjectId.isValid(vendorId)) {
      throw new BadRequestException('Invalid vendor ID');
    }

    const filters: any = {};
    if (status) filters.status = status;
    if (dateFrom) filters.dateFrom = new Date(dateFrom);
    if (dateTo) filters.dateTo = new Date(dateTo);

    const pagination = {
      page: page || 1,
      limit: limit || 10,
    };

    return this.myfService.getVendorPaymentHistory(vendorId, filters, pagination);
  }
}
