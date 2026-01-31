import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PaymentMethod, PaymentMethodDocument } from '../schemas/payment-method.schema';
import {
  VendorSubscription,
  VendorSubscriptionDocument,
} from '../schemas/vendor-subscription.schema';
import { MyFatoorahService } from '../../payments/myfatoorah.service';
import { CreatePaymentMethodDto } from '../dto/create-payment-method.dto';
import { UpdatePaymentMethodDto } from '../dto/update-payment-method.dto';
import { PaymentMethodResponseDto } from '../dto/payment-method-response.dto';
import { PaymentMethodType } from '../enums/payment-method-type.enum';

@Injectable()
export class PaymentMethodsService {
  private readonly logger = new Logger(PaymentMethodsService.name);

  constructor(
    @InjectModel(PaymentMethod.name)
    private paymentMethodModel: Model<PaymentMethodDocument>,
    @InjectModel(VendorSubscription.name)
    private vendorSubscriptionModel: Model<VendorSubscriptionDocument>,
    private readonly myFatoorahService: MyFatoorahService
  ) {}

  /**
   * Create a new payment method for a vendor
   */
  async createPaymentMethod(
    vendorId: string,
    createPaymentMethodDto: CreatePaymentMethodDto,
    createdBy: string
  ): Promise<PaymentMethodResponseDto> {
    this.logger.log(`Creating payment method for vendor ${vendorId}`);

    // Validate vendor ID
    if (!Types.ObjectId.isValid(vendorId)) {
      throw new BadRequestException('Invalid vendor ID');
    }

    // Validate MyFatoorah payment method
    await this.validateMyFatoorahPaymentMethod(createPaymentMethodDto.myfatoorah_payment_method_id);

    // Check if payment method already exists
    const existingPaymentMethod = await this.paymentMethodModel.findOne({
      vendor_id: vendorId,
      myfatoorah_payment_method_id: createPaymentMethodDto.myfatoorah_payment_method_id,
    });

    if (existingPaymentMethod) {
      throw new ConflictException('Payment method already exists for this vendor');
    }

    // Validate payment method details based on type
    this.validatePaymentMethodDetails(createPaymentMethodDto);

    // If this is set as default, unset other defaults
    if (createPaymentMethodDto.is_default) {
      await this.unsetDefaultPaymentMethods(vendorId);
    }

    // Create payment method
    const paymentMethod = new this.paymentMethodModel({
      vendor_id: vendorId,
      type: createPaymentMethodDto.type,
      myfatoorah_payment_method_id: createPaymentMethodDto.myfatoorah_payment_method_id,
      is_default: createPaymentMethodDto.is_default || false,
      status: 'active',
      card_details: createPaymentMethodDto.card_details,
      bank_details: createPaymentMethodDto.bank_details,
      wallet_details: createPaymentMethodDto.wallet_details,
      billing_address: createPaymentMethodDto.billing_address,
      metadata: createPaymentMethodDto.metadata,
      created_by: createdBy,
    });

    const savedPaymentMethod = await paymentMethod.save();

    this.logger.log(`Payment method created successfully: ${savedPaymentMethod._id}`);

    return this.transformToResponseDto(savedPaymentMethod);
  }

  /**
   * Get all payment methods for a vendor
   */
  async getVendorPaymentMethods(vendorId: string): Promise<PaymentMethodResponseDto[]> {
    if (!Types.ObjectId.isValid(vendorId)) {
      throw new BadRequestException('Invalid vendor ID');
    }

    const paymentMethods = await this.paymentMethodModel
      .find({ vendor_id: vendorId })
      .sort({ is_default: -1, createdAt: -1 })
      .lean();

    return paymentMethods.map((pm) => this.transformToResponseDto(pm));
  }

  /**
   * Get a specific payment method by ID
   */
  async getPaymentMethodById(
    paymentMethodId: string,
    vendorId?: string
  ): Promise<PaymentMethodResponseDto> {
    if (!Types.ObjectId.isValid(paymentMethodId)) {
      throw new BadRequestException('Invalid payment method ID');
    }

    const query: Record<string, unknown> = { _id: paymentMethodId };
    if (vendorId) {
      query.vendor_id = vendorId;
    }

    const paymentMethod = await this.paymentMethodModel.findOne(query).lean();

    if (!paymentMethod) {
      throw new NotFoundException('Payment method not found');
    }

    return this.transformToResponseDto(paymentMethod);
  }

  /**
   * Update a payment method
   */
  async updatePaymentMethod(
    paymentMethodId: string,
    vendorId: string,
    updatePaymentMethodDto: UpdatePaymentMethodDto,
    updatedBy: string
  ): Promise<PaymentMethodResponseDto> {
    if (!Types.ObjectId.isValid(paymentMethodId)) {
      throw new BadRequestException('Invalid payment method ID');
    }

    const paymentMethod = await this.paymentMethodModel.findOne({
      _id: paymentMethodId,
      vendor_id: vendorId,
    });

    if (!paymentMethod) {
      throw new NotFoundException('Payment method not found');
    }

    // If setting as default, unset other defaults
    if (updatePaymentMethodDto.is_default) {
      await this.unsetDefaultPaymentMethods(vendorId, paymentMethodId);
    }

    // Update payment method
    const updateData: Record<string, unknown> = {
      ...updatePaymentMethodDto,
      updated_by: updatedBy,
    };

    const updatedPaymentMethod = await this.paymentMethodModel
      .findByIdAndUpdate(paymentMethodId, updateData, { new: true })
      .lean();

    if (!updatedPaymentMethod) {
      throw new NotFoundException('Payment method not found');
    }

    this.logger.log(`Payment method updated successfully: ${paymentMethodId}`);

    return this.transformToResponseDto(updatedPaymentMethod);
  }

  /**
   * Set a payment method as default
   */
  async setDefaultPaymentMethod(
    paymentMethodId: string,
    vendorId: string
  ): Promise<PaymentMethodResponseDto> {
    if (!Types.ObjectId.isValid(paymentMethodId)) {
      throw new BadRequestException('Invalid payment method ID');
    }

    const paymentMethod = await this.paymentMethodModel.findOne({
      _id: paymentMethodId,
      vendor_id: vendorId,
    });

    if (!paymentMethod) {
      throw new NotFoundException('Payment method not found');
    }

    // Unset other defaults
    await this.unsetDefaultPaymentMethods(vendorId, paymentMethodId);

    // Set this as default
    paymentMethod.is_default = true;
    await paymentMethod.save();

    this.logger.log(`Payment method set as default: ${paymentMethodId}`);

    return this.transformToResponseDto(paymentMethod);
  }

  /**
   * Delete a payment method
   */
  async deletePaymentMethod(paymentMethodId: string, vendorId: string): Promise<void> {
    if (!Types.ObjectId.isValid(paymentMethodId)) {
      throw new BadRequestException('Invalid payment method ID');
    }

    const paymentMethod = await this.paymentMethodModel.findOne({
      _id: paymentMethodId,
      vendor_id: vendorId,
    });

    if (!paymentMethod) {
      throw new NotFoundException('Payment method not found');
    }

    // Check if this is the only payment method for an active subscription
    const activeSubscription = await this.vendorSubscriptionModel.findOne({
      vendor_id: vendorId,
      status: { $in: ['active', 'trialing'] },
    });

    if (activeSubscription) {
      const paymentMethodCount = await this.paymentMethodModel.countDocuments({
        vendor_id: vendorId,
        status: 'active',
      });

      if (paymentMethodCount <= 1) {
        throw new ForbiddenException(
          'Cannot delete the only payment method for an active subscription'
        );
      }
    }

    await this.paymentMethodModel.findByIdAndDelete(paymentMethodId);

    this.logger.log(`Payment method deleted successfully: ${paymentMethodId}`);
  }

  /**
   * Get payment status from MyFatoorah
   */
  async getPaymentStatus(invoiceId?: string, paymentId?: string): Promise<Record<string, unknown>> {
    if (!invoiceId && !paymentId) {
      throw new BadRequestException('Either invoiceId or paymentId is required');
    }

    try {
      const statusResponse = await this.myFatoorahService.getPaymentStatus({
        invoiceId,
        paymentId,
      });

      this.logger.log(`Payment status retrieved: ${JSON.stringify(statusResponse)}`);

      return statusResponse;
    } catch (error) {
      this.logger.error(
        `Failed to get payment status: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
      throw new BadRequestException('Failed to retrieve payment status from MyFatoorah');
    }
  }

  /**
   * Update payment method usage statistics
   */
  async updatePaymentMethodUsage(paymentMethodId: string, isSuccessful: boolean): Promise<void> {
    const updateData: Record<string, unknown> = {};

    if (isSuccessful) {
      updateData.last_used_at = new Date();
      updateData.failed_transaction_count = 0;
    } else {
      updateData.$inc = { failed_transaction_count: 1 };
    }

    await this.paymentMethodModel.findByIdAndUpdate(paymentMethodId, updateData);

    this.logger.log(
      `Payment method usage updated: ${paymentMethodId}, successful: ${isSuccessful}`
    );
  }

  /**
   * Get default payment method for a vendor
   */
  async getDefaultPaymentMethod(vendorId: string): Promise<PaymentMethodResponseDto | null> {
    if (!Types.ObjectId.isValid(vendorId)) {
      throw new BadRequestException('Invalid vendor ID');
    }

    const paymentMethod = await this.paymentMethodModel
      .findOne({
        vendor_id: vendorId,
        is_default: true,
        status: 'active',
      })
      .lean();

    return paymentMethod ? this.transformToResponseDto(paymentMethod) : null;
  }

  /**
   * Validate payment method details based on type
   */
  private validatePaymentMethodDetails(createPaymentMethodDto: CreatePaymentMethodDto): void {
    const { type, card_details, bank_details, wallet_details } = createPaymentMethodDto;

    switch (type) {
      case PaymentMethodType.CREDIT_CARD:
      case PaymentMethodType.DEBIT_CARD:
        if (!card_details) {
          throw new BadRequestException('Card details are required for card payments');
        }
        break;

      case PaymentMethodType.BANK_TRANSFER:
        if (!bank_details) {
          throw new BadRequestException('Bank details are required for bank transfers');
        }
        break;

      case PaymentMethodType.DIGITAL_WALLET:
        if (!wallet_details) {
          throw new BadRequestException('Wallet details are required for digital wallets');
        }
        break;

      default:
        throw new BadRequestException('Invalid payment method type');
    }
  }

  /**
   * Validate MyFatoorah payment method
   */
  private async validateMyFatoorahPaymentMethod(myfatoorahPaymentMethodId: string): Promise<void> {
    try {
      // Get available payment methods from MyFatoorah
      const initiateResponse = await this.myFatoorahService.initiatePayment(1, 'KWD');
      const paymentMethods = initiateResponse?.Data?.PaymentMethods || [];

      const isValid = paymentMethods.some(
        (method: any) => method.PaymentMethodId?.toString() === myfatoorahPaymentMethodId
      );

      if (!isValid) {
        throw new BadRequestException('Invalid MyFatoorah payment method ID');
      }
    } catch (error) {
      this.logger.error(
        `MyFatoorah validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
      throw new BadRequestException('Failed to validate payment method with MyFatoorah');
    }
  }

  /**
   * Unset default payment methods for a vendor
   */
  private async unsetDefaultPaymentMethods(
    vendorId: string,
    excludePaymentMethodId?: string
  ): Promise<void> {
    const query: Record<string, unknown> = {
      vendor_id: vendorId,
      is_default: true,
    };

    if (excludePaymentMethodId) {
      query._id = { $ne: excludePaymentMethodId };
    }

    await this.paymentMethodModel.updateMany(query, { is_default: false });
  }

  /**
   * Transform payment method document to response DTO
   */
  private transformToResponseDto(paymentMethod: any): PaymentMethodResponseDto {
    return {
      id: paymentMethod._id?.toString() || paymentMethod.id,
      vendor_id: paymentMethod.vendor_id,
      type: paymentMethod.type,
      myfatoorah_payment_method_id: paymentMethod.myfatoorah_payment_method_id,
      is_default: paymentMethod.is_default,
      status: paymentMethod.status,
      card_details: paymentMethod.card_details,
      bank_details: paymentMethod.bank_details,
      wallet_details: paymentMethod.wallet_details,
      billing_address: paymentMethod.billing_address,
      last_used_at: paymentMethod.last_used_at,
      failed_transaction_count: paymentMethod.failed_transaction_count,
      display_name: this.getDisplayName(paymentMethod),
      is_expired: this.isExpired(paymentMethod),
      metadata: paymentMethod.metadata,
      createdAt: paymentMethod.createdAt,
      updatedAt: paymentMethod.updatedAt,
    };
  }

  /**
   * Get display name for payment method
   */
  private getDisplayName(paymentMethod: any): string {
    if (paymentMethod.card_details) {
      return `${paymentMethod.card_details.brand.toUpperCase()} ****${
        paymentMethod.card_details.last_four
      }`;
    }

    if (paymentMethod.bank_details) {
      return `${paymentMethod.bank_details.bank_name} ****${paymentMethod.bank_details.account_number_last_four}`;
    }

    if (paymentMethod.wallet_details) {
      return `${paymentMethod.wallet_details.wallet_type.replace('_', ' ').toUpperCase()}`;
    }

    return paymentMethod.type.replace('_', ' ').toUpperCase();
  }

  /**
   * Check if payment method is expired
   */
  private isExpired(paymentMethod: any): boolean {
    if (!paymentMethod.card_details) return false;

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;

    return (
      paymentMethod.card_details.exp_year < currentYear ||
      (paymentMethod.card_details.exp_year === currentYear &&
        paymentMethod.card_details.exp_month < currentMonth)
    );
  }
}
