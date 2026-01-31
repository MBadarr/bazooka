import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { HomeService } from './home.service';
import { ResponseMessage } from '../common/decorators/response-message.decorator';

@ApiTags('Home')
@Controller('home')
export class HomeController {
  constructor(private readonly homeService: HomeService) {}

  @Get('categories')
  @ApiOperation({
    summary: 'Get All Categories with Subcategories',
    description:
      'Get list of all categories with their subcategories. **Accessible to:** Public (no authentication required). Returns categories with titles, Arabic titles, active status, and their associated subcategories.',
  })
  @ApiResponse({
    status: 200,
    description: 'Categories with subcategories fetched successfully',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        message: { type: 'string' },
        data: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              title: { type: 'string' },
              arabicTitle: { type: 'string' },
              isActive: { type: 'boolean' },
              sortOrder: { type: 'number' },
              subcategories: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    title: { type: 'string' },
                    arabicTitle: { type: 'string' },
                    isActive: { type: 'boolean' },
                    sortOrder: { type: 'number' },
                  },
                },
              },
            },
          },
        },
      },
    },
  })
  @ResponseMessage('Categories with subcategories fetched successfully')
  getCategories() {
    return this.homeService.getAllCategories();
  }

  @Get('products/on-sale')
  @ApiOperation({
    summary: 'Get On-Sale Products',
    description:
      'Get products that are currently on sale with enhanced vendor and promotion information. **Accessible to:** Public (no authentication required). Returns products grouped by vendor with discount calculations, promotion details, and category/subcategory objects. Optional userId query parameter to check favourites for specific user.',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number for pagination',
    example: 1,
  })
  @ApiQuery({ name: 'perpage', required: false, description: 'Items per page', example: 10 })
  @ApiQuery({
    name: 'userId',
    required: false,
    description: 'User ID to check favourites for (optional)',
  })
  @ApiResponse({ status: 200, description: 'On-sale products fetched successfully' })
  @ResponseMessage('On-sale products fetched successfully')
  getOnSaleProducts(
    @Query('page') page?: string,
    @Query('perpage') perpage?: string,
    @Query('userId') userId?: string,
    @Req() req?: any
  ) {
    // Use userId from query param if provided, otherwise use JWT token
    const finalUserId = userId || req?.user?.userId || req?.user?.id || req?.user?.sub;
    return this.homeService.getOnSaleProducts({ page, perpage }, finalUserId);
  }

  @Get('vendors/active')
  @ApiOperation({
    summary: 'Get Active Vendors',
    description:
      'Get list of active vendors with pagination. **Accessible to:** Public (no authentication required). Returns vendor information including titles, descriptions, ratings, and status.',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number for pagination',
    example: 1,
  })
  @ApiQuery({ name: 'perpage', required: false, description: 'Items per page', example: 10 })
  @ApiResponse({ status: 200, description: 'Active vendors fetched successfully' })
  @ResponseMessage('Active vendors fetched successfully')
  getActiveVendors(@Query() query: any) {
    return this.homeService.getActiveVendors(query);
  }

  @Get('products/featured')
  @ApiOperation({
    summary: 'Get Featured Products',
    description:
      'Get featured products with enhanced vendor and promotion information. **Accessible to:** Public (no authentication required). Returns products grouped by vendor. For products with onSale=false and promotionId=null, discount-related fields are excluded from the response. Optional userId query parameter to check favourites for specific user.',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number for pagination',
    example: 1,
  })
  @ApiQuery({ name: 'perpage', required: false, description: 'Items per page', example: 10 })
  @ApiQuery({
    name: 'userId',
    required: false,
    description: 'User ID to check favourites for (optional)',
  })
  @ApiResponse({ status: 200, description: 'Featured products fetched successfully' })
  @ResponseMessage('Featured products fetched successfully')
  getFeaturedProducts(
    @Query('page') page?: string,
    @Query('perpage') perpage?: string,
    @Query('userId') userId?: string,
    @Req() req?: any
  ) {
    // Use userId from query param if provided, otherwise use JWT token
    const finalUserId = userId || req?.user?.userId || req?.user?.id || req?.user?.sub;
    return this.homeService.getFeaturedProducts({ page, perpage }, finalUserId);
  }
}
