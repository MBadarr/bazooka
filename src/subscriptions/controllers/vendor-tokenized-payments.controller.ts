import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  Request,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { VendorGuard } from '../../auth/vendor.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { MyFatoorahTokenizationService } from '../../payments/services/myfatoorah-tokenization.service';
import { MyFatoorahRecurringPaymentService } from '../../payments/services/myfatoorah-recurring-payment.service';
import {
  CreateTokenizedPaymentMethodDto,
  CreateRecurringSubscriptionDto,
  TokenizedPaymentResponseDto,
  RecurringSubscriptionResponseDto,
  SubscriptionPaymentResultDto,
  TokenDeletionResponseDto,
} from '../dto/tokenized-payments.dto';

@ApiTags('Vendor Tokenized Payments')
@Controller('vendor/tokenized-payments')
@UseGuards(JwtAuthGuard, VendorGuard)
@ApiBearerAuth()
export class VendorTokenizedPaymentsController {
  constructor(
    private readonly tokenizationService: MyFatoorahTokenizationService,
    private readonly recurringPaymentService: MyFatoorahRecurringPaymentService
  ) {}

  @Post('create-token')
  @ApiOperation({
    summary: 'Create payment token for recurring payments',
    description: 'Tokenizes payment method for future recurring payments',
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Payment token created successfully',
    type: TokenizedPaymentResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid payment method data or tokenization failed',
  })
  @ResponseMessage('Payment token created successfully')
  async createPaymentToken(
    @Body() createTokenDto: CreateTokenizedPaymentMethodDto,
    @Request() req: { user: { id: string } }
  ): Promise<TokenizedPaymentResponseDto> {
    const vendorId = req.user.id;

    try {
      // Create payment token with MyFatoorah
      const tokenResult = await this.tokenizationService.createPaymentToken({
        customerName: createTokenDto.customerName,
        customerEmail: createTokenDto.customerEmail,
        customerMobile: createTokenDto.customerMobile,
        customerReference: vendorId,
        paymentMethodId: createTokenDto.paymentMethodId,
        cardNumber: createTokenDto.cardNumber,
        expiryMonth: createTokenDto.expiryMonth,
        expiryYear: createTokenDto.expiryYear,
        securityCode: createTokenDto.securityCode,
        saveToken: createTokenDto.saveToken,
        bypass3DS: createTokenDto.bypass3DS,
      });

      if (!tokenResult.isSuccess) {
        throw new BadRequestException(tokenResult.message);
      }

      // Store token in database
      const paymentMethod = await this.tokenizationService.storePaymentToken(
        vendorId,
        tokenResult.data,
        'TOKENIZED_CARD'
      );

      return {
        tokenId: tokenResult.data.tokenId,
        token: tokenResult.data.token,
        cardInfo: tokenResult.data.cardInfo,
        customerReference: tokenResult.data.customerReference,
        createdAt: paymentMethod.createdAt || new Date(),
      };
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Failed to create payment token'
      );
    }
  }

  @Get('tokens')
  @ApiOperation({
    summary: 'Get all stored payment tokens',
    description: 'Retrieves all payment tokens for the authenticated vendor',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment tokens retrieved successfully',
    type: [TokenizedPaymentResponseDto],
  })
  @ResponseMessage('Payment tokens retrieved successfully')
  async getStoredTokens(
    @Request() req: { user: { id: string } }
  ): Promise<TokenizedPaymentResponseDto[]> {
    const vendorId = req.user.id;

    try {
      const tokensResult = await this.tokenizationService.getCustomerTokens(vendorId);

      if (!tokensResult.isSuccess) {
        throw new BadRequestException(tokensResult.message);
      }

      return tokensResult.data.map((token) => ({
        tokenId: token.tokenId,
        token: token.token,
        cardInfo: token.cardInfo,
        customerReference: vendorId,
        createdAt: new Date(token.createdDate),
      }));
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Failed to retrieve payment tokens'
      );
    }
  }

  @Delete('tokens/:tokenId')
  @ApiOperation({
    summary: 'Delete payment token',
    description: 'Removes a stored payment token',
  })
  @ApiParam({ name: 'tokenId', description: 'Token ID to delete' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment token deleted successfully',
    type: TokenDeletionResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Payment token not found',
  })
  @ResponseMessage('Payment token deleted successfully')
  async deletePaymentToken(@Param('tokenId') tokenId: string): Promise<TokenDeletionResponseDto> {
    try {
      const deleteResult = await this.tokenizationService.deleteCustomerToken(tokenId);

      if (!deleteResult.isSuccess) {
        throw new BadRequestException(deleteResult.message);
      }

      return { message: 'Payment token deleted successfully' };
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Failed to delete payment token'
      );
    }
  }

  @Post('process-subscription-payment/:subscriptionId')
  @ApiOperation({
    summary: 'Process subscription payment using stored token',
    description: 'Charges subscription using stored payment token',
  })
  @ApiParam({ name: 'subscriptionId', description: 'Subscription ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Subscription payment processed successfully',
    type: SubscriptionPaymentResultDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Payment processing failed',
  })
  @ResponseMessage('Subscription payment processed successfully')
  async processSubscriptionPayment(
    @Param('subscriptionId') subscriptionId: string,
    @Request() req: { user: { id: string } }
  ): Promise<SubscriptionPaymentResultDto> {
    try {
      const result = await this.tokenizationService.processSubscriptionPaymentWithToken(
        subscriptionId,
        0, // Amount will be determined from subscription
        'KWD'
      );

      return {
        success: result.success,
        invoiceId: result.invoiceId,
        paymentId: result.paymentId,
        status: result.status,
        message: result.success
          ? 'Subscription payment processed successfully'
          : result.error || 'Payment processing failed',
      };
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Failed to process subscription payment'
      );
    }
  }

  @Post('create-recurring-subscription')
  @ApiOperation({
    summary: 'Create recurring subscription with MyFatoorah',
    description: 'Sets up automatic recurring payments for subscription',
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Recurring subscription created successfully',
    type: RecurringSubscriptionResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Failed to create recurring subscription',
  })
  @ResponseMessage('Recurring subscription created successfully')
  async createRecurringSubscription(
    @Body() createRecurringDto: CreateRecurringSubscriptionDto,
    @Request() req: { user: { id: string } }
  ): Promise<RecurringSubscriptionResponseDto> {
    try {
      const result = await this.recurringPaymentService.createSubscriptionWithRecurringPayment(
        createRecurringDto.subscriptionId,
        createRecurringDto.tokenId
      );

      if (!result.success) {
        throw new BadRequestException(result.error || 'Failed to create recurring subscription');
      }

      // Get recurring payment details
      const recurringDetails = await this.recurringPaymentService.getRecurringPayment(
        result.recurringId!
      );

      return {
        recurringId: result.recurringId!,
        subscriptionId: createRecurringDto.subscriptionId,
        nextExecutionDate: result.nextExecutionDate!,
        intervalType: recurringDetails.data.intervalType,
        intervalValue: recurringDetails.data.intervalValue,
        invoiceValue: recurringDetails.data.invoiceValue,
        isActive: recurringDetails.data.isActive,
      };
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Failed to create recurring subscription'
      );
    }
  }

  @Get('recurring-subscriptions')
  @ApiOperation({
    summary: 'Get all recurring subscriptions',
    description: 'Retrieves all recurring payment subscriptions for the vendor',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Recurring subscriptions retrieved successfully',
    type: [RecurringSubscriptionResponseDto],
  })
  @ResponseMessage('Recurring subscriptions retrieved successfully')
  async getRecurringSubscriptions(
    @Request() req: { user: { id: string } }
  ): Promise<RecurringSubscriptionResponseDto[]> {
    const vendorId = req.user.id;

    try {
      const recurringPayments = await this.recurringPaymentService.getCustomerRecurringPayments(
        vendorId
      );

      if (!recurringPayments.isSuccess) {
        throw new BadRequestException(recurringPayments.message);
      }

      return recurringPayments.data.map((recurring) => ({
        recurringId: recurring.recurringId,
        subscriptionId: recurring.description.includes('SUB_RECURRING_')
          ? recurring.description.split('SUB_RECURRING_')[1]
          : 'unknown',
        nextExecutionDate: recurring.nextExecutionDate,
        intervalType: recurring.intervalType,
        intervalValue: recurring.intervalValue,
        invoiceValue: recurring.invoiceValue,
        isActive: recurring.isActive,
      }));
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Failed to retrieve recurring subscriptions'
      );
    }
  }

  @Put('recurring-subscriptions/:recurringId/cancel')
  @ApiOperation({
    summary: 'Cancel recurring subscription',
    description: 'Cancels automatic recurring payments',
  })
  @ApiParam({ name: 'recurringId', description: 'Recurring payment ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Recurring subscription cancelled successfully',
    type: TokenDeletionResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Recurring subscription not found',
  })
  @ResponseMessage('Recurring subscription cancelled successfully')
  async cancelRecurringSubscription(
    @Param('recurringId') recurringId: string
  ): Promise<TokenDeletionResponseDto> {
    try {
      const cancelResult = await this.recurringPaymentService.cancelRecurringPayment(recurringId);

      if (!cancelResult.isSuccess) {
        throw new BadRequestException(cancelResult.message);
      }

      return { message: 'Recurring subscription cancelled successfully' };
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Failed to cancel recurring subscription'
      );
    }
  }

  @Get('recurring-subscriptions/:recurringId')
  @ApiOperation({
    summary: 'Get recurring subscription details',
    description: 'Retrieves details of a specific recurring subscription',
  })
  @ApiParam({ name: 'recurringId', description: 'Recurring payment ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Recurring subscription details retrieved successfully',
    type: RecurringSubscriptionResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Recurring subscription not found',
  })
  @ResponseMessage('Recurring subscription details retrieved successfully')
  async getRecurringSubscriptionDetails(
    @Param('recurringId') recurringId: string
  ): Promise<RecurringSubscriptionResponseDto> {
    try {
      const recurringDetails = await this.recurringPaymentService.getRecurringPayment(recurringId);

      if (!recurringDetails.isSuccess) {
        throw new BadRequestException(recurringDetails.message);
      }

      return {
        recurringId: recurringDetails.data.recurringId,
        subscriptionId: recurringDetails.data.description.includes('SUB_RECURRING_')
          ? recurringDetails.data.description.split('SUB_RECURRING_')[1]
          : 'unknown',
        nextExecutionDate: recurringDetails.data.nextExecutionDate,
        intervalType: recurringDetails.data.intervalType,
        intervalValue: recurringDetails.data.intervalValue,
        invoiceValue: recurringDetails.data.invoiceValue,
        isActive: recurringDetails.data.isActive,
      };
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Failed to retrieve recurring subscription details'
      );
    }
  }
}
