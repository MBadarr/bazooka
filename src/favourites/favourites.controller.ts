import { Body, Controller, Delete, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
  ApiForbiddenResponse,
  ApiUnauthorizedResponse,
  ApiBadRequestResponse,
  ApiNotFoundResponse,
} from '@nestjs/swagger';
import { FavouritesService } from './favourites.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ClientGuard } from '../auth/client.guard';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { AddFavouriteDto } from './dto/add-favourite.dto';

@ApiTags('Favourites')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, ClientGuard)
@Controller('favourites')
export class FavouritesController {
  constructor(private readonly favouritesService: FavouritesService) {}

  @Post()
  @ApiOperation({
    summary: 'Add Product to Favourites **Accessible to:** client role only',
    description:
      "Add a product to user's favourites list. **Accessible to:** client role only. Vendors, admins, and sub-admins cannot use this feature as it is designed for end customers.",
  })
  @ApiResponse({ status: 201, description: 'Product added to favourites successfully' })
  @ApiBadRequestResponse({ description: 'Invalid product data or product already in favourites' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Only clients can access this resource' })
  @ResponseMessage('Added to favourites')
  add(@Body() dto: AddFavouriteDto, @Req() req: any) {
    const userId = req.user?.userId || req.user?.id || req.user?.sub;
    return this.favouritesService.add(userId, dto);
  }

  @Delete(':productId')
  @ApiOperation({
    summary: 'Remove Product from Favourites **Accessible to:** client role only',
    description:
      "Remove a product from user's favourites list. **Accessible to:** client role only. Users can only remove their own favourites.",
  })
  @ApiParam({
    name: 'productId',
    required: true,
    description: 'Product ID to remove from favourites',
    example: '60f6c3f4e1a3b2c4d5e6f789',
  })
  @ApiResponse({ status: 200, description: 'Product removed from favourites successfully' })
  @ApiNotFoundResponse({ description: 'Product not found in favourites' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Only clients can access this resource' })
  @ResponseMessage('Removed from favourites')
  remove(@Param('productId') productId: string, @Req() req: any) {
    const userId = req.user?.userId || req.user?.id || req.user?.sub;
    return this.favouritesService.remove(userId, productId);
  }

  @Get()
  @ApiOperation({
    summary: "Get User's Favourite Products **Accessible to:** client role only",
    description:
      "Get list of user's favourite products with pagination. **Accessible to:** client role only. Returns products that the authenticated user has added to their favourites.",
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number for pagination',
    example: 1,
  })
  @ApiQuery({ name: 'perpage', required: false, description: 'Items per page', example: 10 })
  @ApiResponse({ status: 200, description: 'Favourite products fetched successfully' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Only clients can access this resource' })
  @ResponseMessage('Favourites fetched successfully')
  list(@Query() query: any, @Req() req: any) {
    const userId = req.user?.userId || req.user?.id || req.user?.sub;
    return this.favouritesService.list(userId, query);
  }

  @Get(':productId')
  @ApiOperation({
    summary: 'Check Favourite Status',
    description:
      "Check if a specific product is in user's favourites. **Accessible to:** client role only. Returns boolean status indicating if the product is favourited by the authenticated user.",
  })
  @ApiParam({
    name: 'productId',
    required: true,
    description: 'Product ID to check favourite status',
    example: '60f6c3f4e1a3b2c4d5e6f789',
  })
  @ApiResponse({ status: 200, description: 'Favourite status fetched successfully' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Only clients can access this resource' })
  @ResponseMessage('Favourite status fetched successfully')
  isFavourited(@Param('productId') productId: string, @Req() req: any) {
    const userId = req.user?.userId || req.user?.id || req.user?.sub;
    return this.favouritesService.isFavourited(userId, productId);
  }
}
