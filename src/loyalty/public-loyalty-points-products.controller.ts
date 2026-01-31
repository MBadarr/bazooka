import { Controller, Get, UseGuards, HttpStatus } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { LoyaltyPointsProductsService } from './loyalty-points-products.service';
import { PublicLoyaltyPointsProductResponseDto } from './dto/loyalty-points-product-response.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ResponseMessage } from '../common/decorators/response-message.decorator';

@ApiTags('Loyalty Points Products')
@Controller('loyalty-points-products')
export class PublicLoyaltyPointsProductsController {
  constructor(private readonly loyaltyPointsProductsService: LoyaltyPointsProductsService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get available loyalty points products for purchase',
    description:
      'Retrieves all active loyalty points products that users can purchase. This endpoint shows only active products without sensitive admin information.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Available loyalty points products retrieved successfully',
    type: PublicLoyaltyPointsProductResponseDto,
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
  @ResponseMessage('Available loyalty points products retrieved successfully')
  async getAvailableProducts() {
    return this.loyaltyPointsProductsService.findActive();
  }
}
