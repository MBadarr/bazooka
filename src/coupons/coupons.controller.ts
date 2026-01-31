import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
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
  ApiQuery,
} from '@nestjs/swagger';
import { CouponsService, CouponFilters } from './coupons.service';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { UpdateCouponDto } from './dto/update-coupon.dto';
import { PublicCouponDto } from './dto/public-coupon.dto';
import { ApplyCouponDto, CouponApplicationResultDto } from './dto/apply-coupon.dto';
import { CreateRedemptionCouponDto } from './dto/create-redemption-coupon.dto';
import { RedemptionCouponResponseDto } from './dto/redemption-coupon-response.dto';
import { UserCouponStatusDto, CouponStatus } from './dto/user-coupon-status.dto';
import { UserCouponsResponseDto } from './dto/user-coupons-response.dto';
import { CouponType } from './schemas/coupon.schema';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminOrSubAdminGuard } from '../auth/admin-or-sub-admin.guard';
import { ClientGuard } from '../auth/client.guard';
import { Messages } from '../common/constants/messages';
import { ResponseMessage } from '../common/decorators/response-message.decorator';

@ApiTags('Coupons')
@Controller('coupons')
export class CouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new coupon (Admin/Sub Admin only)' })
  @ApiCreatedResponse({ type: PublicCouponDto })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin/Sub Admin role' })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ResponseMessage(Messages.CREATE_SUCCESS)
  async create(
    @Body() createCouponDto: CreateCouponDto,
    @Req() req: any
  ): Promise<PublicCouponDto> {
    const userId = req.user?.sub || req.user?.id;
    const coupon = await this.couponsService.create(createCouponDto, userId);
    return coupon as unknown as PublicCouponDto;
  }

  @Get()
  @ApiOperation({ summary: 'Get all coupons with optional filters and pagination' })
  @ApiOkResponse({
    description: 'Coupons retrieved successfully with pagination',
    schema: {
      type: 'object',
      properties: {
        records: {
          type: 'array',
          items: { $ref: '#/components/schemas/PublicCouponDto' },
        },
        pagination: {
          type: 'object',
          properties: {
            totalRecords: { type: 'number' },
            page: { type: 'number' },
            limit: { type: 'number' },
            totalPages: { type: 'number' },
          },
        },
      },
    },
  })
  @ApiQuery({
    name: 'type',
    required: false,
    description: 'Filter by coupon type',
    enum: CouponType,
  })
  @ApiQuery({
    name: 'vendorIds',
    required: false,
    description: 'Filter by vendor IDs (comma-separated)',
  })
  @ApiQuery({
    name: 'productIds',
    required: false,
    description: 'Filter by product IDs (comma-separated)',
  })
  @ApiQuery({ name: 'isActive', required: false, description: 'Filter by active status' })
  @ApiQuery({
    name: 'validFrom',
    required: false,
    description: 'Filter by valid from date (ISO string)',
  })
  @ApiQuery({
    name: 'validTo',
    required: false,
    description: 'Filter by valid to date (ISO string)',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number for pagination (default: 1)',
  })
  @ApiQuery({
    name: 'perpage',
    required: false,
    description: 'Number of items per page (default: 10)',
  })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async findAll(
    @Query('type') type?: CouponType,
    @Query('vendorIds') vendorIds?: string,
    @Query('productIds') productIds?: string,
    @Query('isActive') isActive?: string,
    @Query('validFrom') validFrom?: string,
    @Query('validTo') validTo?: string,
    @Query('page') page?: string,
    @Query('perpage') perpage?: string
  ): Promise<{
    records: PublicCouponDto[];
    pagination: {
      totalRecords: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  }> {
    const filters: CouponFilters = {};

    if (type) filters.type = type;
    if (vendorIds) filters.applicableVendors = vendorIds.split(',');
    if (productIds) filters.applicableProducts = productIds.split(',');
    if (isActive !== undefined) filters.isActive = isActive === 'true';
    if (validFrom) filters.validFrom = new Date(validFrom);
    if (validTo) filters.validTo = new Date(validTo);

    const result = await this.couponsService.findAllPaginated(filters, { page, perpage });
    return {
      records: result.records as any as PublicCouponDto[],
      pagination: result.pagination,
    };
  }

  @Get('vendors-and-products')
  @ApiOperation({ summary: 'Get all vendors and products for coupon creation' })
  @ApiOkResponse({
    description: 'Vendors and products data retrieved successfully',
    schema: {
      type: 'object',
      properties: {
        vendors: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              _id: { type: 'string' },
              title: { type: 'string' },
              arabicTitle: { type: 'string' },
            },
          },
        },
        products: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              _id: { type: 'string' },
              title: { type: 'string' },
              arabicTitle: { type: 'string' },
            },
          },
        },
      },
    },
  })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async getVendorsAndProducts() {
    return this.couponsService.getVendorsAndProducts();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single coupon by ID' })
  @ApiOkResponse({ type: PublicCouponDto })
  @ApiNotFoundResponse({ description: 'Coupon not found' })
  @ApiParam({ name: 'id', description: 'Coupon ID' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async findOne(@Param('id') id: string): Promise<PublicCouponDto> {
    const coupon = await this.couponsService.findOne(id);
    return coupon as unknown as PublicCouponDto;
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a coupon (Admin/Sub Admin only)' })
  @ApiOkResponse({ type: PublicCouponDto })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiNotFoundResponse({ description: 'Coupon not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires Admin/Sub Admin role' })
  @ApiParam({ name: 'id', description: 'Coupon ID' })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ResponseMessage(Messages.UPDATE_SUCCESS)
  async update(
    @Param('id') id: string,
    @Body() updateCouponDto: UpdateCouponDto
  ): Promise<PublicCouponDto> {
    const coupon = await this.couponsService.update(id, updateCouponDto);
    return coupon as unknown as PublicCouponDto;
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a coupon (hard delete)' })
  @ApiOkResponse({ description: 'Coupon deleted successfully' })
  @ApiNotFoundResponse({ description: 'Coupon not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires Admin/Sub Admin role' })
  @ApiParam({ name: 'id', description: 'Coupon ID' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ResponseMessage(Messages.DELETE_SUCCESS)
  async remove(@Param('id') id: string): Promise<{ message: string }> {
    return this.couponsService.deleteCoupon(id);
  }

  @Patch(':id/toggle-active')
  @ApiOperation({ summary: 'Toggle coupon active status (Admin/Sub Admin only)' })
  @ApiOkResponse({ type: PublicCouponDto })
  @ApiNotFoundResponse({ description: 'Coupon not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires Admin/Sub Admin role' })
  @ApiParam({ name: 'id', description: 'Coupon ID' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ResponseMessage('Coupon status toggled successfully')
  async toggleActiveStatus(@Param('id') id: string): Promise<PublicCouponDto> {
    const coupon = await this.couponsService.toggleActiveStatus(id);
    return coupon as unknown as PublicCouponDto;
  }

  @Post('apply')
  @ApiOperation({ summary: 'Apply a coupon to cart' })
  @ApiOkResponse({ type: CouponApplicationResultDto })
  @ApiBadRequestResponse({ description: 'Validation error or coupon usage limit exceeded' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires client role' })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @UseGuards(JwtAuthGuard, ClientGuard)
  @ApiBearerAuth()
  @ResponseMessage('Coupon application completed')
  async applyCoupon(@Body() applyCouponDto: ApplyCouponDto): Promise<CouponApplicationResultDto> {
    return this.couponsService.applyCoupon(applyCouponDto);
  }

  @Get('code/:code')
  @ApiOperation({ summary: 'Get a coupon by code' })
  @ApiOkResponse({ type: PublicCouponDto })
  @ApiNotFoundResponse({ description: 'Coupon not found' })
  @ApiParam({ name: 'code', description: 'Coupon code' })
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async findByCode(@Param('code') code: string): Promise<PublicCouponDto> {
    const coupon = await this.couponsService.findByCode(code);
    return coupon as unknown as PublicCouponDto;
  }

  @Get('user/:userId/usage')
  @ApiOperation({ summary: 'Get user coupon usage history' })
  @ApiOkResponse({ description: 'User coupon usage history' })
  @ApiParam({ name: 'userId', description: 'User ID' })
  @ApiQuery({ name: 'couponId', required: false, description: 'Filter by specific coupon ID' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async getUserCouponUsage(@Param('userId') userId: string, @Query('couponId') couponId?: string) {
    return this.couponsService.getUserCouponUsage(userId, couponId);
  }

  @Post('redemption')
  @ApiOperation({ summary: 'Create a coupon from redemption points' })
  @ApiCreatedResponse({ type: RedemptionCouponResponseDto })
  @ApiBadRequestResponse({ description: 'Validation error or insufficient points' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ResponseMessage('Coupon created successfully from redemption points')
  async createRedemptionCoupon(
    @Body() createRedemptionDto: CreateRedemptionCouponDto,
    @Req() req: any
  ): Promise<RedemptionCouponResponseDto> {
    const userId = req.user?.sub || req.user?.id;
    return this.couponsService.createRedemptionCoupon(createRedemptionDto, userId);
  }

  @Get('user/my-coupons')
  @ApiOperation({ summary: 'Get coupons for the authenticated user with status information' })
  @ApiOkResponse({
    description: 'User coupons with status retrieved successfully',
    type: UserCouponsResponseDto,
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number for pagination (default: 1)',
  })
  @ApiQuery({
    name: 'perpage',
    required: false,
    description: 'Number of items per page (default: 10)',
  })
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async getUserCoupons(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('perpage') perpage?: string
  ): Promise<UserCouponsResponseDto> {
    const userId = req.user?.sub || req.user?.id;
    return this.couponsService.getUserCouponsWithStatus(userId, { page, perpage });
  }
}
