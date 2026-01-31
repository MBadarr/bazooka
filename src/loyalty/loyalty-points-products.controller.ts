import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  UsePipes,
  ValidationPipe,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiConflictResponse,
  ApiParam,
  ApiBadRequestResponse,
} from '@nestjs/swagger';
import { LoyaltyPointsProductsService } from './loyalty-points-products.service';
import { CreateLoyaltyPointsProductDto } from './dto/create-loyalty-points-product.dto';
import { UpdateLoyaltyPointsProductDto } from './dto/update-loyalty-points-product.dto';
import { QueryLoyaltyPointsProductsDto } from './dto/query-loyalty-points-products.dto';
import {
  LoyaltyPointsProductResponseDto,
  LoyaltyPointsProductListResponseDto,
} from './dto/loyalty-points-product-response.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminOrSubAdminGuard } from '../auth/admin-or-sub-admin.guard';
import { ResponseMessage } from '../common/decorators/response-message.decorator';

@ApiTags('Loyalty Points Products (Admin)')
@Controller('admin/loyalty-points-products')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
export class LoyaltyPointsProductsController {
  constructor(private readonly loyaltyPointsProductsService: LoyaltyPointsProductsService) {}

  @Post()
  @ApiOperation({
    summary: 'Create a new loyalty points product',
    description:
      'Creates a new loyalty points product configuration. Only admins and sub-admins can access this endpoint.',
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Loyalty points product created successfully',
    type: LoyaltyPointsProductResponseDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid JWT token',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 401 },
        message: { type: 'string', example: 'Unauthorized' },
      },
    },
  })
  @ApiForbiddenResponse({
    description: 'Forbidden: requires admin or sub_admin role',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 403 },
        message: { type: 'string', example: 'Forbidden resource' },
      },
    },
  })
  @ApiConflictResponse({
    description: 'Product with this amount already exists',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 409 },
        message: {
          type: 'string',
          example: 'A loyalty points product with amount 1 already exists',
        },
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Invalid input data',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 400 },
        message: { type: 'array', items: { type: 'string' } },
        error: { type: 'string', example: 'Bad Request' },
      },
    },
  })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @ResponseMessage('Loyalty points product created successfully')
  async create(@Body() createDto: CreateLoyaltyPointsProductDto) {
    return this.loyaltyPointsProductsService.create(createDto);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all loyalty points products with pagination and filtering',
    description:
      'Retrieves loyalty points products with support for pagination, filtering, and sorting. Only admins and sub-admins can access this endpoint.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Loyalty points products retrieved successfully',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean', example: true },
        message: { type: 'string', example: 'Loyalty points products retrieved successfully' },
        data: {
          type: 'array',
          items: { $ref: '#/components/schemas/LoyaltyPointsProductDto' },
        },
        pagination: {
          type: 'object',
          properties: {
            page: { type: 'number', example: 1 },
            limit: { type: 'number', example: 10 },
            total: { type: 'number', example: 25 },
            totalPages: { type: 'number', example: 3 },
            hasNext: { type: 'boolean', example: true },
            hasPrev: { type: 'boolean', example: false },
          },
        },
      },
    },
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @ResponseMessage('Loyalty points products retrieved successfully')
  async findAll(@Query() query: QueryLoyaltyPointsProductsDto) {
    return this.loyaltyPointsProductsService.findAll(query);
  }

  @Get('active')
  @ApiOperation({
    summary: 'Get all active loyalty points products',
    description:
      'Retrieves only active loyalty points products that are available for purchase. Only admins and sub-admins can access this endpoint.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Active loyalty points products retrieved successfully',
    type: LoyaltyPointsProductListResponseDto,
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @ResponseMessage('Active loyalty points products retrieved successfully')
  async findActive() {
    return this.loyaltyPointsProductsService.findActive();
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get loyalty points product by ID',
    description:
      'Retrieves a specific loyalty points product by its ID. Only admins and sub-admins can access this endpoint.',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB ObjectId of the loyalty points product',
    type: 'string',
    example: '507f1f77bcf86cd799439011',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Loyalty points product retrieved successfully',
    type: LoyaltyPointsProductResponseDto,
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @ApiNotFoundResponse({
    description: 'Loyalty points product not found',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 404 },
        message: { type: 'string', example: 'Loyalty points product not found' },
      },
    },
  })
  @ResponseMessage('Loyalty points product retrieved successfully')
  async findOne(@Param('id') id: string) {
    return this.loyaltyPointsProductsService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update loyalty points product by ID',
    description:
      'Updates a specific loyalty points product. Only admins and sub-admins can access this endpoint.',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB ObjectId of the loyalty points product',
    type: 'string',
    example: '507f1f77bcf86cd799439011',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Loyalty points product updated successfully',
    type: LoyaltyPointsProductResponseDto,
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @ApiNotFoundResponse({ description: 'Loyalty points product not found' })
  @ApiConflictResponse({ description: 'Product with this amount already exists' })
  @ApiBadRequestResponse({ description: 'Invalid input data' })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @ResponseMessage('Loyalty points product updated successfully')
  async update(@Param('id') id: string, @Body() updateDto: UpdateLoyaltyPointsProductDto) {
    return this.loyaltyPointsProductsService.update(id, updateDto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete loyalty points product by ID',
    description:
      'Permanently deletes a loyalty points product. Only admins and sub-admins can access this endpoint.',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB ObjectId of the loyalty points product',
    type: 'string',
    example: '507f1f77bcf86cd799439011',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Loyalty points product deleted successfully',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean', example: true },
        message: { type: 'string', example: 'Loyalty points product deleted successfully' },
        data: { type: 'array', items: {}, example: [] },
      },
    },
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @ApiNotFoundResponse({ description: 'Loyalty points product not found' })
  @ResponseMessage('Loyalty points product deleted successfully')
  async remove(@Param('id') id: string) {
    return this.loyaltyPointsProductsService.remove(id);
  }

  @Patch(':id/toggle-status')
  @ApiOperation({
    summary: 'Toggle active status of loyalty points product',
    description:
      'Toggles the active status of a loyalty points product between active and inactive. Only admins and sub-admins can access this endpoint.',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB ObjectId of the loyalty points product',
    type: 'string',
    example: '507f1f77bcf86cd799439011',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Loyalty points product status toggled successfully',
    type: LoyaltyPointsProductResponseDto,
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @ApiNotFoundResponse({ description: 'Loyalty points product not found' })
  async toggleStatus(@Param('id') id: string) {
    return this.loyaltyPointsProductsService.toggleStatus(id);
  }
}
