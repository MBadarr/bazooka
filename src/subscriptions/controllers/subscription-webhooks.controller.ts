import {
  Controller,
  Post,
  Body,
  Headers,
  HttpStatus,
  Logger,
  Req,
  Res,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiTags, ApiOperation, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { WebhookEventProcessorService } from '../services/webhook-event-processor.service';
import { IdempotentWebhookService } from '../services/idempotent-webhook.service';
import { MyFatoorahRecurringPaymentService } from '../../payments/services/myfatoorah-recurring-payment.service';
import { WebhookEventDto, WebhookResponseDto, WebhookEventType } from '../dto/webhook-event.dto';

interface RequestWithRawBody extends Request {
  rawBody?: Buffer;
}

@ApiTags('Subscription Webhooks')
@Controller('webhooks/subscriptions')
@UseGuards(ThrottlerGuard)
export class SubscriptionWebhooksController {
  private readonly logger = new Logger(SubscriptionWebhooksController.name);

  constructor(
    private readonly webhookProcessor: WebhookEventProcessorService,
    private readonly idempotentWebhookService: IdempotentWebhookService,
    private readonly recurringPaymentService: MyFatoorahRecurringPaymentService
  ) {}

  @Post('myfatoorah/payment-status')
  @Throttle({ default: { limit: 100, ttl: 60000 } })
  @ApiOperation({
    summary: 'Handle MyFatoorah payment status webhooks',
    description: 'Processes payment status updates from MyFatoorah for subscription payments',
  })
  @ApiHeader({
    name: 'x-myfatoorah-signature',
    description: 'MyFatoorah webhook signature for verification',
    required: true,
  })
  @ApiHeader({
    name: 'x-myfatoorah-eventid',
    description: 'MyFatoorah event ID',
    required: false,
  })
  @ApiHeader({
    name: 'x-myfatoorah-eventtype',
    description: 'MyFatoorah event type',
    required: false,
  })
  @ApiResponse({
    status: 200,
    description: 'Webhook processed successfully',
    type: WebhookResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid webhook signature or payload',
  })
  @ApiResponse({
    status: 429,
    description: 'Rate limit exceeded',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error processing webhook',
  })
  async handlePaymentStatusWebhook(
    @Req() req: RequestWithRawBody,
    @Res() res: Response,
    @Headers() headers: Record<string, string>,
    @Body() body: Record<string, unknown>
  ): Promise<void> {
    const startTime = Date.now();
    let eventKey: string | undefined;

    try {
      // Get raw body for signature verification
      const rawBody = req.rawBody || Buffer.from(JSON.stringify(body));

      // Extract headers
      const signature = headers['x-myfatoorah-signature'] || headers['X-MyFatoorah-Signature'];
      const providerEventId = headers['x-myfatoorah-eventid'] || headers['X-MyFatoorah-EventId'];
      const eventType = headers['x-myfatoorah-eventtype'] || headers['X-MyFatoorah-EventType'];

      if (!signature) {
        throw new BadRequestException('Missing webhook signature');
      }

      // Generate event key for deduplication
      eventKey = this.idempotentWebhookService.generateEventKey(rawBody, providerEventId);

      // Log webhook receipt
      this.logger.log(`Received webhook: ${eventKey}`, {
        providerEventId,
        eventType,
        invoiceId: (body?.Data as Record<string, unknown>)?.InvoiceId || body?.InvoiceId,
        paymentId:
          (body?.Data as Record<string, unknown>)?.PaymentId ||
          (
            (body?.Data as Record<string, unknown>)?.InvoiceTransactions as Array<
              Record<string, unknown>
            >
          )?.[0]?.PaymentId,
      });

      // Prepare webhook event data
      const webhookEventData = {
        eventKey,
        providerEventId,
        eventType: this.mapEventType(eventType),
        signature,
        payload: body as Record<string, unknown>,
        headers,
        rawBody,
      };

      // Process webhook event with idempotency
      const processingResult = await this.idempotentWebhookService.processWebhookIdempotent(
        webhookEventData
      );

      if (!processingResult.success && !processingResult.alreadyProcessed) {
        throw new BadRequestException(processingResult.error || 'Webhook processing failed');
      }

      // Send success response
      const response: WebhookResponseDto = {
        success: true,
        message: 'Webhook processed successfully',
        eventKey,
        processedAt: new Date().toISOString(),
      };

      this.logger.log(`Successfully processed webhook: ${eventKey} in ${Date.now() - startTime}ms`);

      res.status(HttpStatus.OK).json(response);
    } catch (error) {
      const processingTime = Date.now() - startTime;

      this.logger.error(`Webhook processing failed: ${eventKey || 'unknown'}`, {
        error: error instanceof Error ? error.message : error,
        processingTime,
        stack: error instanceof Error ? error.stack : undefined,
      });

      if (error instanceof BadRequestException) {
        res.status(HttpStatus.BAD_REQUEST).json({
          success: false,
          message: error.message,
          eventKey,
          processedAt: new Date().toISOString(),
        });
      } else {
        res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
          success: false,
          message: 'Internal server error processing webhook',
          eventKey,
          processedAt: new Date().toISOString(),
        });
      }
    }
  }

  @Post('myfatoorah/subscription-status')
  @Throttle({ default: { limit: 100, ttl: 60000 } })
  @ApiOperation({
    summary: 'Handle MyFatoorah subscription status webhooks',
    description: 'Processes subscription status updates from MyFatoorah',
  })
  @ApiHeader({
    name: 'x-myfatoorah-signature',
    description: 'MyFatoorah webhook signature for verification',
    required: true,
  })
  @ApiHeader({
    name: 'x-myfatoorah-eventid',
    description: 'MyFatoorah event ID',
    required: false,
  })
  @ApiHeader({
    name: 'x-myfatoorah-eventtype',
    description: 'MyFatoorah event type',
    required: false,
  })
  @ApiResponse({
    status: 200,
    description: 'Webhook processed successfully',
    type: WebhookResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid webhook signature or payload',
  })
  @ApiResponse({
    status: 429,
    description: 'Rate limit exceeded',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error processing webhook',
  })
  async handleSubscriptionStatusWebhook(
    @Req() req: RequestWithRawBody,
    @Res() res: Response,
    @Headers() headers: Record<string, string>,
    @Body() body: Record<string, unknown>
  ): Promise<void> {
    const startTime = Date.now();
    let eventKey: string | undefined;

    try {
      // Get raw body for signature verification
      const rawBody = req.rawBody || Buffer.from(JSON.stringify(body));

      // Extract headers
      const signature = headers['x-myfatoorah-signature'] || headers['X-MyFatoorah-Signature'];
      const providerEventId = headers['x-myfatoorah-eventid'] || headers['X-MyFatoorah-EventId'];
      const eventType = headers['x-myfatoorah-eventtype'] || headers['X-MyFatoorah-EventType'];

      if (!signature) {
        throw new BadRequestException('Missing webhook signature');
      }

      // Verify webhook signature
      const isValidSignature = this.webhookProcessor.verifyWebhookSignature(rawBody, signature);
      if (!isValidSignature) {
        this.logger.warn('Invalid webhook signature received', {
          signature: signature?.substring(0, 10) + '...',
          providerEventId,
          eventType,
        });
        throw new BadRequestException('Invalid webhook signature');
      }

      // Generate event key for deduplication
      eventKey = this.webhookProcessor.generateEventKey(rawBody, providerEventId);

      // Log webhook receipt
      this.logger.log(`Received subscription webhook: ${eventKey}`, {
        providerEventId,
        eventType,
        subscriptionId:
          (body?.Data as Record<string, unknown>)?.SubscriptionId || body?.SubscriptionId,
        customerId:
          (body?.Data as Record<string, unknown>)?.CustomerReference || body?.CustomerReference,
      });

      // Prepare webhook event data
      const webhookEventData = {
        eventKey,
        providerEventId,
        eventType: WebhookEventType.SUBSCRIPTION_UPDATED,
        signature,
        payload: body as Record<string, unknown>,
        headers,
        rawBody,
      };

      // Process webhook event
      await this.webhookProcessor.processWebhookEvent(webhookEventData);

      // Send success response
      const response: WebhookResponseDto = {
        success: true,
        message: 'Subscription webhook processed successfully',
        eventKey,
        processedAt: new Date().toISOString(),
      };

      this.logger.log(
        `Successfully processed subscription webhook: ${eventKey} in ${Date.now() - startTime}ms`
      );

      res.status(HttpStatus.OK).json(response);
    } catch (error) {
      const processingTime = Date.now() - startTime;

      this.logger.error(`Subscription webhook processing failed: ${eventKey || 'unknown'}`, {
        error: error instanceof Error ? error.message : error,
        processingTime,
        stack: error instanceof Error ? error.stack : undefined,
      });

      if (error instanceof BadRequestException) {
        res.status(HttpStatus.BAD_REQUEST).json({
          success: false,
          message: error.message,
          eventKey,
          processedAt: new Date().toISOString(),
        });
      } else {
        res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
          success: false,
          message: 'Internal server error processing subscription webhook',
          eventKey,
          processedAt: new Date().toISOString(),
        });
      }
    }
  }

  @Post('test')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: 'Test webhook endpoint',
    description: 'Test endpoint for webhook integration testing (development only)',
  })
  @ApiResponse({
    status: 200,
    description: 'Test webhook received',
    type: WebhookResponseDto,
  })
  async testWebhook(@Body() body: WebhookEventDto): Promise<WebhookResponseDto> {
    // Only allow in development environment
    if (process.env.NODE_ENV === 'production') {
      throw new BadRequestException('Test endpoint not available in production');
    }

    this.logger.log('Test webhook received', {
      eventType: body.eventType,
      providerEventId: body.providerEventId,
      payload: body.payload,
    });

    return {
      success: true,
      message: 'Test webhook received successfully',
      eventKey: `test_${Date.now()}`,
      processedAt: new Date().toISOString(),
    };
  }

  /**
   * Map MyFatoorah event type to internal event type
   */
  private mapEventType(eventType?: string): WebhookEventType {
    if (!eventType) {
      return WebhookEventType.UNKNOWN;
    }

    const eventTypeLower = eventType.toLowerCase();

    if (eventTypeLower.includes('payment') && eventTypeLower.includes('success')) {
      return WebhookEventType.PAYMENT_SUCCESS;
    }
    if (eventTypeLower.includes('payment') && eventTypeLower.includes('fail')) {
      return WebhookEventType.PAYMENT_FAILED;
    }
    if (eventTypeLower.includes('payment') && eventTypeLower.includes('cancel')) {
      return WebhookEventType.PAYMENT_CANCELLED;
    }
    if (eventTypeLower.includes('refund') && eventTypeLower.includes('success')) {
      return WebhookEventType.REFUND_SUCCESS;
    }
    if (eventTypeLower.includes('refund') && eventTypeLower.includes('fail')) {
      return WebhookEventType.REFUND_FAILED;
    }
    if (eventTypeLower.includes('invoice') && eventTypeLower.includes('create')) {
      return WebhookEventType.INVOICE_CREATED;
    }
    if (eventTypeLower.includes('invoice') && eventTypeLower.includes('expire')) {
      return WebhookEventType.INVOICE_EXPIRED;
    }
    if (eventTypeLower.includes('subscription')) {
      return WebhookEventType.SUBSCRIPTION_UPDATED;
    }

    return WebhookEventType.UNKNOWN;
  }

  @Post('myfatoorah/recurring-execution')
  @Throttle({ default: { limit: 100, ttl: 60000 } })
  @ApiOperation({
    summary: 'Handle MyFatoorah recurring payment execution webhooks',
    description: 'Processes recurring payment execution updates from MyFatoorah',
  })
  @ApiHeader({
    name: 'x-myfatoorah-signature',
    description: 'MyFatoorah webhook signature for verification',
    required: true,
  })
  @ApiResponse({
    status: 200,
    description: 'Recurring payment webhook processed successfully',
    type: WebhookResponseDto,
  })
  async handleRecurringPaymentExecutionWebhook(
    @Req() req: RequestWithRawBody,
    @Res() res: Response,
    @Headers() headers: Record<string, string>,
    @Body() body: Record<string, unknown>
  ): Promise<void> {
    const startTime = Date.now();
    let eventKey: string | undefined;

    try {
      // Get raw body for signature verification
      const rawBody = req.rawBody || Buffer.from(JSON.stringify(body));

      // Extract headers
      const signature = headers['x-myfatoorah-signature'] || headers['X-MyFatoorah-Signature'];
      const providerEventId = headers['x-myfatoorah-eventid'] || headers['X-MyFatoorah-EventId'];
      const eventType = headers['x-myfatoorah-eventtype'] || headers['X-MyFatoorah-EventType'];

      if (!signature) {
        throw new BadRequestException('Missing webhook signature');
      }

      // Generate event key for deduplication
      eventKey = this.idempotentWebhookService.generateEventKey(rawBody, providerEventId);

      // Log webhook receipt
      this.logger.log(`Received recurring payment webhook: ${eventKey}`, {
        providerEventId,
        eventType,
        recurringId: (body?.Data as Record<string, unknown>)?.RecurringId || body?.RecurringId,
        executionId: (body?.Data as Record<string, unknown>)?.ExecutionId || body?.ExecutionId,
        invoiceId: (body?.Data as Record<string, unknown>)?.InvoiceId || body?.InvoiceId,
      });

      // Prepare webhook event data
      const webhookEventData = {
        eventKey,
        providerEventId,
        eventType: WebhookEventType.SUBSCRIPTION_UPDATED,
        signature,
        payload: body as Record<string, unknown>,
        headers,
        rawBody,
      };

      // Process recurring payment webhook with idempotency
      const processingResult = await this.idempotentWebhookService.processWebhookIdempotent(
        webhookEventData
      );

      if (processingResult.success || processingResult.alreadyProcessed) {
        // Also process with recurring payment service
        await this.recurringPaymentService.processRecurringPaymentWebhook(body);
      }

      if (!processingResult.success && !processingResult.alreadyProcessed) {
        throw new BadRequestException(
          processingResult.error || 'Recurring payment webhook processing failed'
        );
      }

      // Send success response
      const response: WebhookResponseDto = {
        success: true,
        message: 'Recurring payment webhook processed successfully',
        eventKey,
        processedAt: new Date().toISOString(),
      };

      this.logger.log(
        `Successfully processed recurring payment webhook: ${eventKey} in ${
          Date.now() - startTime
        }ms`
      );

      res.status(HttpStatus.OK).json(response);
    } catch (error) {
      const processingTime = Date.now() - startTime;

      this.logger.error(`Recurring payment webhook processing failed: ${eventKey || 'unknown'}`, {
        error: error instanceof Error ? error.message : error,
        processingTime,
        stack: error instanceof Error ? error.stack : undefined,
      });

      if (error instanceof BadRequestException) {
        res.status(HttpStatus.BAD_REQUEST).json({
          success: false,
          message: error.message,
          eventKey,
          processedAt: new Date().toISOString(),
        });
      } else {
        res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
          success: false,
          message: 'Internal server error processing recurring payment webhook',
          eventKey,
          processedAt: new Date().toISOString(),
        });
      }
    }
  }
}
