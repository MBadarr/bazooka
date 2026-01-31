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
import { AdminGuard } from '../../auth/admin.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { PaymentMethodsService } from '../services/payment-methods.service';
import { CreatePaymentMethodDto, UpdatePaymentMethodDto, PaymentMethodResponseDto } from '../dto';

@ApiTags('Admin Payment Methods')
@Controller('admin/payment-methods')
@UseGuards(JwtAuthGuard, AdminGuard)
@ApiBearerAuth()
export class AdminPaymentMethodsController {
  constructor(private readonly paymentMethodsService: PaymentMethodsService) {}

  @Get('vendor/:vendorId')
  @ApiOperation({ summary: 'Get all payment methods for a specific vendor' })
  @ApiParam({ name: 'vendorId', description: 'Vendor ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Payment methods retrieved successfully',
    type: [PaymentMethodResponseDto],
  })
  @ResponseMessage('Payment methods retrieved successfully')
  async getVendorPaymentMethods(
    @Param('vendorId') vendorId: string
  ): Promise<PaymentMethodResponseDto[]> {
    return this.paymentMethodsService.getVendorPaymentMethods(vendorId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a specific payment method by ID (admin access)' })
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
    @Param('id') paymentMethodId: string
  ): Promise<PaymentMethodResponseDto> {
    return this.paymentMethodsService.getPaymentMethodById(paymentMethodId);
  }

  @Post('vendor/:vendorId')
  @ApiOperation({ summary: 'Create a payment method for a vendor (admin)' })
  @ApiParam({ name: 'vendorId', description: 'Vendor ID' })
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
  async createPaymentMethodForVendor(
    @Param('vendorId') vendorId: string,
    @Body() createPaymentMethodDto: CreatePaymentMethodDto,
    @Request() req: { user: { id: string } }
  ): Promise<PaymentMethodResponseDto> {
    const createdBy = req.user.id;
    return this.paymentMethodsService.createPaymentMethod(
      vendorId,
      createPaymentMethodDto,
      createdBy
    );
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a payment method (admin)' })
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
    const updatedBy = req.user.id;

    // Get the payment method to find the vendor ID
    const paymentMethod = await this.paymentMethodsService.getPaymentMethodById(paymentMethodId);

    return this.paymentMethodsService.updatePaymentMethod(
      paymentMethodId,
      paymentMethod.vendor_id,
      updatePaymentMethodDto,
      updatedBy
    );
  }

  @Post(':id/set-default')
  @ApiOperation({ summary: 'Set a payment method as default (admin)' })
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
    @Param('id') paymentMethodId: string
  ): Promise<PaymentMethodResponseDto> {
    // Get the payment method to find the vendor ID
    const paymentMethod = await this.paymentMethodsService.getPaymentMethodById(paymentMethodId);

    return this.paymentMethodsService.setDefaultPaymentMethod(
      paymentMethodId,
      paymentMethod.vendor_id
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a payment method (admin)' })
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
  async deletePaymentMethod(@Param('id') paymentMethodId: string): Promise<void> {
    // Get the payment method to find the vendor ID
    const paymentMethod = await this.paymentMethodsService.getPaymentMethodById(paymentMethodId);

    return this.paymentMethodsService.deletePaymentMethod(paymentMethodId, paymentMethod.vendor_id);
  }

  @Get('status/payment')
  @ApiOperation({ summary: 'Get payment status from MyFatoorah (admin)' })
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
    return this.paymentMethodsService.getPaymentStatus(invoiceId, paymentId);
  }
}
