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
  Query,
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
import { VendorGuard } from '../../auth/vendor.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { PaymentMethodsService } from '../services/payment-methods.service';
import { CreatePaymentMethodDto, UpdatePaymentMethodDto, PaymentMethodResponseDto } from '../dto';

@ApiTags('Vendor Payment Methods')
@Controller('vendor/payment-methods')
@UseGuards(JwtAuthGuard, VendorGuard)
@ApiBearerAuth()
export class VendorPaymentMethodsController {
  constructor(private readonly paymentMethodsService: PaymentMethodsService) {}

  @Get()
  @ApiOperation({ summary: 'Get all payment methods for the authenticated vendor' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment methods retrieved successfully',
    type: [PaymentMethodResponseDto],
  })
  @ResponseMessage('Payment methods retrieved successfully')
  async getPaymentMethods(
    @Request() req: { user: { id: string } }
  ): Promise<PaymentMethodResponseDto[]> {
    const vendorId = req.user.id;
    return this.paymentMethodsService.getVendorPaymentMethods(vendorId);
  }

  @Get('default')
  @ApiOperation({ summary: 'Get the default payment method for the authenticated vendor' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Default payment method retrieved successfully',
    type: PaymentMethodResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No default payment method found',
  })
  @ResponseMessage('Default payment method retrieved successfully')
  async getDefaultPaymentMethod(
    @Request() req: { user: { id: string } }
  ): Promise<PaymentMethodResponseDto | null> {
    const vendorId = req.user.id;
    return this.paymentMethodsService.getDefaultPaymentMethod(vendorId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a specific payment method by ID' })
  @ApiParam({ name: 'id', description: 'Payment method ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment method retrieved successfully',
    type: PaymentMethodResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Payment method not found',
  })
  @ResponseMessage('Payment method retrieved successfully')
  async getPaymentMethodById(
    @Param('id') paymentMethodId: string,
    @Request() req: { user: { id: string } }
  ): Promise<PaymentMethodResponseDto> {
    const vendorId = req.user.id;
    return this.paymentMethodsService.getPaymentMethodById(paymentMethodId, vendorId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new payment method' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Payment method created successfully',
    type: PaymentMethodResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid payment method data',
  })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: 'Payment method already exists',
  })
  @ResponseMessage('Payment method created successfully')
  async createPaymentMethod(
    @Body() createPaymentMethodDto: CreatePaymentMethodDto,
    @Request() req: { user: { id: string } }
  ): Promise<PaymentMethodResponseDto> {
    const vendorId = req.user.id;
    const createdBy = req.user.id;
    console.log('Create Apyment --------------------------- ', createPaymentMethodDto);
    return this.paymentMethodsService.createPaymentMethod(
      vendorId,
      createPaymentMethodDto,
      createdBy
    );
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a payment method' })
  @ApiParam({ name: 'id', description: 'Payment method ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment method updated successfully',
    type: PaymentMethodResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Payment method not found',
  })
  @ResponseMessage('Payment method updated successfully')
  async updatePaymentMethod(
    @Param('id') paymentMethodId: string,
    @Body() updatePaymentMethodDto: UpdatePaymentMethodDto,
    @Request() req: { user: { id: string } }
  ): Promise<PaymentMethodResponseDto> {
    const vendorId = req.user.id;
    const updatedBy = req.user.id;
    return this.paymentMethodsService.updatePaymentMethod(
      paymentMethodId,
      vendorId,
      updatePaymentMethodDto,
      updatedBy
    );
  }

  @Post(':id/set-default')
  @ApiOperation({ summary: 'Set a payment method as default' })
  @ApiParam({ name: 'id', description: 'Payment method ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment method set as default successfully',
    type: PaymentMethodResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Payment method not found',
  })
  @ResponseMessage('Payment method set as default successfully')
  async setDefaultPaymentMethod(
    @Param('id') paymentMethodId: string,
    @Request() req: { user: { id: string } }
  ): Promise<PaymentMethodResponseDto> {
    const vendorId = req.user.id;
    return this.paymentMethodsService.setDefaultPaymentMethod(paymentMethodId, vendorId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a payment method' })
  @ApiParam({ name: 'id', description: 'Payment method ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment method deleted successfully',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Payment method not found',
  })
  @ApiResponse({
    status: HttpStatus.FORBIDDEN,
    description: 'Cannot delete the only payment method for an active subscription',
  })
  @ResponseMessage('Payment method deleted successfully')
  async deletePaymentMethod(
    @Param('id') paymentMethodId: string,
    @Request() req: { user: { id: string } }
  ): Promise<void> {
    const vendorId = req.user.id;
    return this.paymentMethodsService.deletePaymentMethod(paymentMethodId, vendorId);
  }

  @Get('status/payment')
  @ApiOperation({ summary: 'Get payment status from MyFatoorah' })
  @ApiQuery({ name: 'invoiceId', required: false, description: 'MyFatoorah invoice ID' })
  @ApiQuery({ name: 'paymentId', required: false, description: 'MyFatoorah payment ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment status retrieved successfully',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Either invoiceId or paymentId is required',
  })
  @ResponseMessage('Payment status retrieved successfully')
  async getPaymentStatus(
    @Query('invoiceId') invoiceId?: string,
    @Query('paymentId') paymentId?: string
  ): Promise<Record<string, unknown>> {
    if (!invoiceId && !paymentId) {
      throw new BadRequestException('Either invoiceId or paymentId is required');
    }

    return this.paymentMethodsService.getPaymentStatus(invoiceId, paymentId);
  }
}
