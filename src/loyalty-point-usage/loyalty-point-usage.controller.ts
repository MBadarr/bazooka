import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ClientGuard } from '../auth/client.guard';
import { LoyaltyPointUsageService } from './loyalty-point-usage.service';
import { PurchaseLoyaltyPointsDto } from './dto/purchase-loyalty-points.dto';

@ApiTags('Loyalty Point Usage')
@Controller('loyalty-point-usage')
@UseGuards(JwtAuthGuard, ClientGuard)
@ApiBearerAuth()
export class LoyaltyPointUsageController {
  constructor(private readonly loyaltyPointUsageService: LoyaltyPointUsageService) {}

  @Post('purchase')
  @ApiOperation({ summary: 'Purchase loyalty points' })
  @ApiResponse({
    status: 201,
    description: 'Loyalty points purchased successfully',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        message: { type: 'string' },
        data: {
          type: 'object',
          properties: {
            purchaseId: { type: 'string' },
            points: { type: 'number' },
            amount: { type: 'number' },
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - Invalid data or transaction already processed',
  })
  @ApiResponse({
    status: 404,
    description: 'Loyalty points product not found',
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
  async purchaseLoyaltyPoints(@Body() purchaseDto: PurchaseLoyaltyPointsDto) {
    return this.loyaltyPointUsageService.purchaseLoyaltyPoints(purchaseDto);
  }
}
