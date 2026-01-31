import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiBearerAuth,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { UserPointsService } from './loyalty.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@ApiTags('User Points')
@Controller('user-points')
export class UserPointsController {
  constructor(private readonly userPointsService: UserPointsService) {}

  @Get(':userId')
  @ApiBearerAuth()
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiOperation({ summary: 'Get user points and transaction history' })
  @ApiParam({ name: 'userId', description: 'User ID', type: 'string' })
  @ApiResponse({
    status: 200,
    description: 'User points data retrieved successfully',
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
              userId: { type: 'string' },
              availableBalance: { type: 'number' },
              totalEarned: { type: 'number' },
              totalRedeemed: { type: 'number' },
              totalPurchased: { type: 'number' },
              transactionHistory: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    type: { type: 'string', enum: ['Earned', 'Redeemed', 'Purchased'] },
                    points: { type: 'number' },
                    date: { type: 'string', format: 'date-time' },
                    description: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
    },
  })
  @UseGuards(JwtAuthGuard)
  async getUserTransaction(@Param('userId') userId: string) {
    return this.userPointsService.getUserTransaction(userId);
  }
}
