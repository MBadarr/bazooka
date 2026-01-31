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
  UseInterceptors,
  UsePipes,
  ValidationPipe,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Request } from 'express';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { FilterProductsDto } from './dto/filter-products.dto';
import { BulkDeleteProductsDto } from './dto/bulk-delete-products.dto';
import { FilterResponseDto } from './dto/filter-response.dto';
import { ActiveVendorProductSummaryDto } from './dto/active-vendor-product-summary.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { VendorOrAdminGuard } from '../auth/vendor-or-admin.guard';
import { AdminOrSubAdminGuard } from '../auth/admin-or-sub-admin.guard';
import { Messages } from '../common/constants/messages';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { VendorGuard } from '../auth/vendor.guard';
import {
  FeatureAccessGuard,
  RequireProductLimit,
} from '../subscriptions/guards/feature-access.guard';
import { SubscriptionDataInterceptor } from '../subscriptions/interceptors/subscription-data.interceptor';

interface AuthenticatedRequest extends Request {
  user?: {
    id?: string;
    sub?: string;
    userId?: string;
    roles?: string[];
    vendorId?: string;
  };
}

@ApiTags('Products')
@Controller('products')
@UseInterceptors(SubscriptionDataInterceptor) // Inject subscription data
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  // Public read routes
  @Get()
  @ApiOperation({
    summary: 'List products (public, active only) with pagination',
    description:
      'Returns paginated list of products. Optional userId query parameter to check favorites for specific user.',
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
  @ApiQuery({
    name: 'userId',
    required: false,
    description: 'User ID to check favorites for (optional)',
  })
  @ApiOkResponse({ description: 'List of products' })
  async findAll(
    @Req() req: AuthenticatedRequest,
    @Query('page') page?: string,
    @Query('perpage') perpage?: string,
    @Query('userId') userId?: string
  ) {
    // Use userId from query param if provided, otherwise use JWT token
    const finalUserId = userId || req.user?.id || req.user?.sub;
    return this.productsService.findAll({ page, perpage }, finalUserId);
  }

  @Get('filter')
  @ApiOperation({
    summary: 'Filter products with vendor-grouped response structure',
    description:
      'Filter products by vendor, price range, discount, popularity, category, subcategory, rating, search term, promotion ID, and featured status. Returns products grouped by vendor with enhanced information.',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number for pagination (default: 1)',
    example: 1,
  })
  @ApiQuery({
    name: 'perpage',
    required: false,
    description: 'Number of items per page (default: 10)',
    example: 10,
  })
  @ApiQuery({
    name: 'promotionId',
    required: false,
    description:
      'Promotion ID to filter by - validates vendorId matches between products and promotions',
  })
  @ApiQuery({
    name: 'isFeatured',
    required: false,
    description:
      'Filter by featured status: null (show all), true (featured only), false (non-featured only)',
    example: null,
  })
  @ApiQuery({
    name: 'productStatus',
    required: false,
    description:
      'Filter by product status: null (show all - default), active (active only), pending (pending only), rejected (rejected only), inactive (inactive only)',
  })
  @ApiOkResponse({
    description: 'Products grouped by vendor with enhanced data and applied filters',
    type: FilterResponseDto,
  })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async filterProducts(
    @Query() filterDto: FilterProductsDto,
    @Req() req: AuthenticatedRequest
  ): Promise<FilterResponseDto> {
    // Use userId from JWT token if available
    const userId = req.user?.userId || req.user?.id || req.user?.sub;
    return this.productsService.filterProducts(filterDto, userId);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get product by id (public)',
    description:
      'Returns product details. Optional userId query parameter to check if product is favorited by specific user.',
  })
  @ApiParam({ name: 'id', required: true, description: 'Product ID' })
  @ApiQuery({
    name: 'userId',
    required: false,
    description: 'User ID to check favorites for (optional)',
  })
  @ApiOkResponse({ description: 'Product details' })
  async findOne(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
    @Query('userId') userId?: string
  ) {
    // Use userId from query param if provided, otherwise use JWT token
    const finalUserId = userId || req.user?.userId || req.user?.id || req.user?.sub;
    return this.productsService.findOne(id, finalUserId);
  }

  // Vendor read own
  @Get('vendor/me')
  @ApiOperation({
    summary: 'List my products (vendor only) with pagination and enhanced data',
    description:
      "Returns paginated list of vendor's own products. Requires active vendor status with approved KYC.",
  })
  @ApiBearerAuth()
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
  @ApiOkResponse({ description: 'List of vendor products with enhanced data' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: vendor not found or not active' })
  @UseGuards(JwtAuthGuard, VendorGuard)
  async findMine(
    @Req() req: AuthenticatedRequest,
    @Query('page') page?: string,
    @Query('perpage') perpage?: string
  ) {
    const userId = req.user?.userId || req.user?.id || req.user?.sub;
    if (!userId) {
      throw new BadRequestException('User ID not found');
    }
    return this.productsService.findAllByVendorPaginatedByUserId(userId, { page, perpage });
  }

  @Post('vendors/active-products')
  @ApiOperation({
    summary: 'List active products for vendors (public)',
    description: 'Returns all active products for the specified vendor IDs.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        vendorIds: {
          type: 'array',
          description: 'List of vendor IDs',
          items: { type: 'string' },
        },
      },
      required: ['vendorIds'],
    },
  })
  @ApiOkResponse({
    description: 'List of active products for the Admin',
    type: [ActiveVendorProductSummaryDto],
  })
  @ApiBearerAuth()
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @UseGuards(JwtAuthGuard , AdminOrSubAdminGuard)
  async findActiveProductsByVendor(
    @Body('vendorIds') vendorIds: string[],
    @Req() _req: AuthenticatedRequest
  ) {
    if (!Array.isArray(vendorIds) || vendorIds.length === 0) {
      throw new BadRequestException('vendorIds must be a non-empty array');
    }
    return this.productsService.findActiveProductsByVendorIds(vendorIds);
  }

  // Admin/SubAdmin read all
  @Get('admin/all')
  @ApiOperation({
    summary: 'List all products (admin/sub_admin) with pagination and enhanced data',
    description:
      'Returns paginated list of all products grouped by vendor with enhanced information including category details, promotion info, and favorites status.',
  })
  @ApiBearerAuth()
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
  @ApiOkResponse({ description: 'List of all products grouped by vendor with enhanced data' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  async findAllAdmin(
    @Query('page') page?: string,
    @Query('perpage') perpage?: string,
    @Req() req?: AuthenticatedRequest
  ) {
    const userId = req?.user?.userId || req?.user?.id || req?.user?.sub;
    return this.productsService.findAllAdminPaginated({ page, perpage }, userId);
  }

  // Protected write routes: vendor, admin, sub_admin
  @Post()
  @ApiOperation({
    summary:
      'Create product (Vendor: requires ACTIVE vendor and APPROVED KYC; Admin/Sub Admin: must target ACTIVE vendor with APPROVED KYC)',
  })
  @ApiBearerAuth()
  @ApiCreatedResponse({ description: 'Product created' })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor, admin, or sub_admin role' })
  @UseGuards(JwtAuthGuard, VendorOrAdminGuard, FeatureAccessGuard)
  @RequireProductLimit()
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @ResponseMessage(Messages.CREATE_SUCCESS)
  async create(@Body() dto: CreateProductDto, @Req() req: AuthenticatedRequest) {
    const userId = req.user?.sub || req.user?.id;
    if (!userId) {
      throw new BadRequestException('User ID not found');
    }
    const role = req.user?.roles || [];
    return this.productsService.create(dto, userId, role);
  }
  @Patch(':id')
  @ApiOperation({ summary: 'Update product (vendor/admin/sub_admin)' })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Product updated' })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor, admin, or sub_admin role' })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @UseGuards(JwtAuthGuard, VendorOrAdminGuard)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
    @Req() req: AuthenticatedRequest
  ) {
    const roles: string[] = req.user?.roles || [];
    const isAdmin =
      Array.isArray(roles) && (roles.includes('admin') || roles.includes('sub_admin'));
    if (isAdmin) {
      return this.productsService.update(id, dto);
    }
    return this.productsService.update(id, {
      ...dto,
      vendorId: req.user?.vendorId,
    } as UpdateProductDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete product (vendor/admin/sub_admin)' })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Product deleted' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor, admin, or sub_admin role' })
  @UseGuards(JwtAuthGuard, VendorOrAdminGuard)
  async remove(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest
  ) {
    const roles: string[] = req.user?.roles || [];
    const isAdmin =
      Array.isArray(roles) && (roles.includes('admin') || roles.includes('sub_admin'));
    if (isAdmin) {
      return this.productsService.update(id, {
        isActive: false,
      } as UpdateProductDto);
    }
    // Vendor soft delete own
    return this.productsService.update(id, {
      vendorId: req.user?.vendorId,
      isActive: false,
    } as UpdateProductDto);
  }

  @Delete('bulk/delete')
  @ApiOperation({ summary: 'Delete multiple products (vendor/admin/sub_admin)' })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Products deleted successfully' })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor, admin, or sub_admin role' })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @UseGuards(JwtAuthGuard, VendorOrAdminGuard)
  @ResponseMessage('Products deleted successfully')
  async bulkRemove(@Body() dto: BulkDeleteProductsDto, @Req() req: AuthenticatedRequest) {
    const roles: string[] = req.user?.roles || [];
    const isAdmin =
      Array.isArray(roles) && (roles.includes('admin') || roles.includes('sub_admin'));

    if (isAdmin) {
      // Admin can delete any products
      return this.productsService.bulkRemove(dto.productIds);
    } else {
      // Vendor can only delete their own products
      const userId = req.user?.sub || req.user?.id;
      if (!userId) {
        throw new BadRequestException('User ID not found');
      }
      return this.productsService.bulkRemoveForVendor(dto.productIds, userId);
    }
  }

  @Get('vendor/listing')
  @ApiOperation({
    summary: 'Get vendors with their latest products (client only) - OPTIMIZED',
    description:
      'Returns paginated list of vendors with their latest products. Only accessible by client users. Supports filtering by isFeatured and onSale. Optimized for performance.',
  })
  @ApiOkResponse({
    description: 'Vendor listing with products',
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: Only clients can access this resource' })
  @ApiQuery({
    name: 'isFeatured',
    required: false,
    description:
      'Filter by featured products. Values: null (all), true (featured only), false (non-featured only)',
    schema: { type: 'string', enum: ['null', 'true', 'false'] },
    example: 'null',
  })
  @ApiQuery({
    name: 'onSale',
    required: false,
    description:
      'Filter by on-sale products. Values: null (all), true (on-sale only), false (not on-sale only)',
    schema: { type: 'string', enum: ['null', 'true', 'false'] },
    example: 'null',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number for pagination (default: 1)',
  })
  @ApiQuery({
    name: 'perpage',
    required: false,
    description: 'Number of vendors per page (default: 4, max: 10)',
  })
  @ResponseMessage('Vendor listing retrieved successfully')
  async getVendorListing(
    @Req() req: AuthenticatedRequest,
    @Query('isFeatured') isFeatured?: string,
    @Query('onSale') onSale?: string,
    @Query('page') page?: number,
    @Query('perpage') perpage?: number
  ) {
    // Parse and validate boolean filters
    const parseBooleanParam = (param?: string): boolean | null | undefined => {
      if (param === undefined || param === '') return undefined;
      if (param === 'null') return null;
      if (param === 'true') return true;
      if (param === 'false') return false;

      // Handle case-insensitive boolean strings
      const lowerParam = param.toLowerCase();
      if (lowerParam === 'true') return true;
      if (lowerParam === 'false') return false;

      // If invalid value, treat as undefined
      return undefined;
    };

    // Validate pagination parameters (following existing pattern)
    const validatedPage = Math.max(1, page || 1);
    const validatedPerpage = Math.min(10, Math.max(1, perpage || 4));

    const parsedFilters = {
      isFeatured: parseBooleanParam(isFeatured),
      onSale: parseBooleanParam(onSale),
      page: validatedPage,
      perpage: validatedPerpage,
    };

    const userId = req?.user?.userId || req?.user?.id || req?.user?.sub;
    return await this.productsService.getVendorListing(parsedFilters, userId);
  }
}
