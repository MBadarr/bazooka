import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiParam,
} from '@nestjs/swagger';
import { VendorsService } from './vendors.service';
import { CreateVendorDto } from './dto/create-vendor.dto';
import { UpdateVendorDto } from './dto/update-vendor.dto';
import { UpdateVendorFeaturedDto } from './dto/update-vendor-featured.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { VendorGuard } from '../auth/vendor.guard';
import { PublicVendorDto } from './dto/public-vendor.dto';
import { ActiveVendorSummaryDto } from './dto/active-vendor-summary.dto';
import { Messages } from '../common/constants/messages';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { AdminOrSubAdminGuard } from '../auth/admin-or-sub-admin.guard';

@ApiTags('Vendors')
@Controller('vendors')
export class VendorsController {
  constructor(private readonly vendorsService: VendorsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new vendor (User with Vendor Role can create vendor)' })
  @ApiCreatedResponse({ type: PublicVendorDto })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor role' })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @UseGuards(JwtAuthGuard, VendorGuard)
  @ApiBearerAuth()
  @ResponseMessage(Messages.CREATE_SUCCESS)
  async create(@Body() dto: CreateVendorDto, @Req() req: any): Promise<any> {
    // Set userId from token, not from payload
    const userId = req.user?.sub || req.user?.id;
    return this.vendorsService.create(dto, userId);
  }

  @Get('me')
  @ApiOperation({ summary: 'Get my vendor profile (Vendor only)' })
  @ApiOkResponse({
    type: PublicVendorDto,
    description: 'Vendor profile with user information',
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor role' })
  @ApiNotFoundResponse({ description: 'Vendor profile not found' })
  @UseGuards(JwtAuthGuard, VendorGuard)
  @ApiBearerAuth()
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async getMyProfile(@Req() req: any): Promise<any> {
    const userId = req.user?.sub || req.user?.id;
    return this.vendorsService.getMyProfile(userId);
  }

  @Get()
  @ApiOperation({ summary: 'List all vendors (Admin/Sub Admin only)' })
  @ApiOkResponse({ type: [PublicVendorDto] })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async findAll(): Promise<any[]> {
    return this.vendorsService.findAll();
  }

  @Get('active')
  @ApiOperation({ summary: 'List active vendors' })
  @ApiOkResponse({ type: [ActiveVendorSummaryDto] })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ResponseMessage(Messages.FETCH_SUCCESS)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async findActiveSummaries(): Promise<ActiveVendorSummaryDto[]> {
    return await this.vendorsService.findActiveVendorSummaries();
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a vendor by id (User with Vendor Role can update vendor)' })
  @ApiParam({ name: 'id', required: true, description: 'Vendor id' })
  @ApiOkResponse({ type: PublicVendorDto })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor role' })
  @ApiNotFoundResponse({ description: 'Vendor not found' })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @UseGuards(JwtAuthGuard, VendorGuard)
  @ApiBearerAuth()
  @ResponseMessage(Messages.UPDATE_SUCCESS)
  async update(@Param('id') id: string, @Body() dto: UpdateVendorDto): Promise<any> {
    return this.vendorsService.update(id, dto);
  }

  @Patch(':id/featured')
  @ApiOperation({ summary: 'Update vendor featured status (Admin/Sub Admin only)' })
  @ApiParam({ name: 'id', required: true, description: 'Vendor id' })
  @ApiOkResponse({ type: PublicVendorDto })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @ApiNotFoundResponse({ description: 'Vendor not found' })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ResponseMessage(Messages.UPDATE_SUCCESS)
  async updateFeaturedStatus(
    @Param('id') id: string,
    @Body() dto: UpdateVendorFeaturedDto,
  ): Promise<any> {
    return this.vendorsService.updateFeaturedStatus(id, dto.isFeatured);
  }

  @Post('save-business-profile')
  @ApiOperation({ summary: 'Save business profile data to vendors table (Vendor only)' })
  @ApiOkResponse({
    description: 'Business profile data saved successfully with full vendor information',
    type: PublicVendorDto,
  })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor role' })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @UseGuards(JwtAuthGuard, VendorGuard)
  @ApiBearerAuth()
  @ResponseMessage('Business profile data saved successfully')
  async saveBusinessProfile(@Body() dto: CreateVendorDto, @Req() req: any): Promise<any> {
    const userId = req.user?.sub || req.user?.id;
    return this.vendorsService.saveBusinessProfile(dto, userId);
  }

  @Get('get-business-by-kyc-id/:kyc_id')
  @ApiOperation({ summary: 'Get vendor profile by KYC ID (Vendor only)' })
  @ApiParam({
    name: 'kyc_id',
    required: true,
    description: 'KYC ID',
    example: '60f6c3f4e1a3b2c4d5e6f789',
  })
  @ApiOkResponse({
    description: 'Vendor profile retrieved successfully',
    type: PublicVendorDto,
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor role' })
  @ApiNotFoundResponse({ description: 'KYC record or vendor profile not found' })
  @UseGuards(JwtAuthGuard, VendorGuard)
  @ApiBearerAuth()
  @ResponseMessage('Vendor profile retrieved successfully')
  async getCompleteBusinessByKycId(@Param('kyc_id') kycId: string, @Req() req: any): Promise<any> {
    const userId = req.user?.sub || req.user?.id;
    return this.vendorsService.getCompleteBusinessByKycId(kycId, userId);
  }

  // @Patch('complete-business/:kyc_id')
  // @ApiOperation({ summary: 'Update complete business information by KYC ID (Vendor only)' })
  // @ApiParam({
  //   name: 'kyc_id',
  //   required: true,
  //   description: 'KYC ID',
  //   example: '60f6c3f4e1a3b2c4d5e6f789',
  // })
  // @ApiOkResponse({
  //   description: 'Complete business information updated successfully',
  //   schema: {
  //     properties: {
  //       vendor: { type: 'object' },
  //       kyc: { type: 'object' },
  //       kycDocuments: { type: 'array' },
  //     },
  //   },
  // })
  // @ApiBadRequestResponse({ description: 'Validation error' })
  // @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  // @ApiForbiddenResponse({ description: 'Forbidden: requires vendor role' })
  // @ApiNotFoundResponse({ description: 'KYC record not found' })
  // @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  // @UseGuards(JwtAuthGuard, VendorGuard)
  // @ApiBearerAuth()
  // @ResponseMessage('Complete business information updated successfully')
  // async updateCompleteBusinessByKycId(
  //   @Param('kyc_id') kycId: string,
  //   @Body() dto: CreateVendorDto,
  //   @Req() req: any
  // ): Promise<any> {
  //   const userId = req.user?.sub || req.user?.id;
  //   return this.vendorsService.updateCompleteBusinessByKycId(kycId, dto, userId);
  // }

  @Delete(':id')
  @ApiOperation({ summary: 'Only Admin and Sub Admin can delete vendor' })
  @ApiParam({ name: 'id', required: true, description: 'Vendor id' })
  @ApiOkResponse({
    description: 'Delete status',
    schema: { properties: { success: { type: 'boolean', example: true } } },
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor role' })
  @ApiNotFoundResponse({ description: 'Vendor not found' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ResponseMessage(Messages.DELETE_SUCCESS)
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    return this.vendorsService.remove(id);
  }
}
