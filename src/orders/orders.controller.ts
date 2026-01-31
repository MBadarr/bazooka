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
  NotFoundException,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiBody,
} from '@nestjs/swagger';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { UpdateShipmentStatusDto } from './dto/update-shipment-status.dto';
import { CancelOrderDto } from './dto/cancel-order.dto';
import { AdminOrdersPaginationDto } from './dto/admin-orders-pagination.dto';
import { AdminOrdersResponseDto } from './dto/admin-orders-response.dto';
import { LoyaltyDiscountDto, LoyaltyDiscountResponseDto } from './dto/loyalty-discount.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ClientGuard } from '../auth/client.guard';
import { VendorOrAdminGuard } from '../auth/vendor-or-admin.guard';
import { AdminOrSubAdminGuard } from '../auth/admin-or-sub-admin.guard';

@ApiTags('Orders')
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @UseGuards(JwtAuthGuard, ClientGuard)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Create a new order (client checkout). COD does not require transactionId.',
  })
  @ApiBody({
    type: CreateOrderDto,
    examples: {
      CashOnDelivery: {
        summary: 'Cash on Delivery (no transactionId required)',
        value: {
          userId: '65f1c2a0e6a4e5b1a1c3d5e7',
          vendorId: '65f1c2a0e6a4e5b1a1c3d5e8',
          items: [
            {
              vendorId: '65f1c2a0e6a4e5b1a1c3d5e8',
              userId: '65f1c2a0e6a4e5b1a1c3d5e7',
              productId: '66aa22bb33cc44dd55ee66ff',
              title: 'iPhone 15 Pro',
              description: '256GB, Black',
              categoryId: '66aa22bb33cc44dd55ee6601',
              subcategoryId: '66aa22bb33cc44dd55ee6602',
              quantity: 2,
              unitPriceCents: 29900,
              finalPriceCents: 59800,
              imageUrls: ['https://cdn.example.com/products/iphone15pro/main.jpg'],
              isReturnable: true,
            },
          ],
          currency: 'KWD',
          totals: {
            subtotalCents: 59800,
            totalDiscountCents: 0,
            totalTaxCents: 0,
            shippingCents: 0,
            handlingCents: 0,
            totalPayableCents: 59800,
          },
          userAddressId: '66aa22bb33cc44dd55ee6603',
          customerNotes: 'Please deliver between 5-7 PM',
          paymentMethod: 'cod',
          appliedLoyaltyPoints: 0,
          availableLoyaltyPoints: 0,
          pointsDiscountAmount: 0,
          metadata: { source: 'web' },
        },
      },
      CardPayment: {
        summary: 'Card payment (transactionId required)',
        value: {
          userId: '65f1c2a0e6a4e5b1a1c3d5e7',
          vendorId: '65f1c2a0e6a4e5b1a1c3d5e8',
          transactionId: 'TXN-1234567890',
          items: [
            {
              vendorId: '65f1c2a0e6a4e5b1a1c3d5e8',
              userId: '65f1c2a0e6a4e5b1a1c3d5e7',
              productId: '66aa22bb33cc44dd55ee66ff',
              title: 'iPhone 15 Pro',
              description: '256GB, Black',
              categoryId: '66aa22bb33cc44dd55ee6601',
              subcategoryId: '66aa22bb33cc44dd55ee6602',
              quantity: 1,
              unitPriceCents: 29900,
              appliedPromotionId: '66aa22bb33cc44dd55ee6610',
              couponCode: 'WELCOME10',
              finalPriceCents: 29900,
              isLoyaltyPointsAvailable: true,
              appliedLoyaltyPoints: 400,
              imageUrls: ['https://cdn.example.com/products/iphone15pro/main.jpg'],
            },
          ],
          currency: 'KWD',
          totals: {
            subtotalCents: 29900,
            totalDiscountCents: 0,
            totalTaxCents: 0,
            shippingCents: 0,
            handlingCents: 0,
            totalPayableCents: 29900,
          },
          userAddressId: '66aa22bb33cc44dd55ee6603',
          customerNotes: 'Leave with security if not available',
          paymentMethod: 'card',
          couponCode: 'WELCOME10',
          appliedLoyaltyPoints: 0,
          availableLoyaltyPoints: 0,
          pointsDiscountAmount: 0,
          metadata: { source: 'mobile_app' },
        },
      },
    },
  })
  @ApiCreatedResponse({ description: 'Order created' })
  @ApiBadRequestResponse({ description: 'Validation error or insufficient stock' })
  async create(@Body() dto: CreateOrderDto, @Req() req: any) {
    const requesterId = req.user?.id || req.user?.sub;
    // Ensure the jwt user matches the DTO userId
    if (dto.userId && requesterId && String(dto.userId) !== String(requesterId)) {
      throw { status: 403, message: 'userId mismatch with authenticated user' } as any;
    }
    dto.userId = requesterId || dto.userId;
    return this.orders.create(dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard, ClientGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get my orders (client)' })
  @ApiOkResponse({ description: 'List of my orders' })
  async findMy(@Req() req: any) {
    const userId = req.user?.id || req.user?.sub;
    return this.orders.findMy(userId);
  }

  @Get('vendor')
  @UseGuards(JwtAuthGuard, VendorOrAdminGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get orders for my vendor (vendor/admin)' })
  @ApiOkResponse({ description: 'Paginated list of vendor orders', type: AdminOrdersResponseDto })
  async findVendor(@Req() req: any, @Query() query: AdminOrdersPaginationDto) {
    // Prefer vendorId from token if available; otherwise resolve by userId → vendor
    const userId = req.user?.id || req.user?.sub;
    let vendorId = req.user?.vendorId as string | undefined;

    if (!vendorId) {
      const vendor = await this.orders.findVendorByUserId(userId);
      if (!vendor) {
        throw new NotFoundException('Vendor not found for current user');
      }
      vendorId = vendor.id; // Mongoose document provides id getter
    }

    return this.orders.findVendorOrders(vendorId!, query);
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin: list all orders with pagination' })
  @ApiOkResponse({ description: 'Paginated list of all orders', type: AdminOrdersResponseDto })
  async findAllAdmin(@Query() query: AdminOrdersPaginationDto) {
    return this.orders.findAllAdminPaginated(query);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiParam({ name: 'id', description: 'Order ID' })
  @ApiOperation({ summary: 'Get order by ID (access-controlled)' })
  @ApiOkResponse({ description: 'Order details' })
  @ApiForbiddenResponse({ description: 'Not allowed' })
  @ApiUnauthorizedResponse({ description: 'Unauthorized' })
  async findOne(@Param('id') id: string, @Req() req: any) {
    const requester = {
      userId: req.user?.id || req.user?.sub,
      vendorId: req.user?.vendorId,
      isAdmin: !!req.user?.isAdmin || !!req.user?.isSubAdmin,
    };
    return this.orders.findByIdForRequester(id, requester);
  }

  @Patch(':id/status')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiParam({ name: 'id' })
  @ApiOperation({ summary: 'Vendor/Admin: Update order status' })
  async updateStatus(@Param('id') id: string, @Body() dto: UpdateOrderStatusDto) {
    return this.orders.updateStatus(id, dto.orderStatus);
  }

  @Patch(':id/shipment')
  @UseGuards(JwtAuthGuard, VendorOrAdminGuard)
  @ApiBearerAuth()
  @ApiParam({ name: 'id' })
  @ApiOperation({ summary: 'Vendor/Admin: Update shipment status' })
  async updateShipment(@Param('id') id: string, @Body() dto: UpdateShipmentStatusDto) {
    return this.orders.updateShipmentStatus(id, dto.shipmentStatus);
  }

  @Post(':id/cancel')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiParam({ name: 'id' })
  @ApiOperation({
    summary: 'Client/Vendor/Admin: Cancel an order (access-controlled). Rolls back stock.',
  })
  async cancel(@Param('id') id: string, @Body() dto: CancelOrderDto, @Req() req: any) {
    const requester = {
      userId: req.user?.id || req.user?.sub,
      vendorId: req.user?.vendorId,
      isAdmin: !!req.user?.isAdmin || !!req.user?.isSubAdmin,
    };
    return this.orders.cancel(id, requester, dto?.reason);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ApiParam({ name: 'id' })
  @ApiOperation({ summary: 'Admin: Patch update order (dangerous)' })
  async adminUpdate(@Param('id') id: string, @Body() patch: any) {
    return this.orders.adminUpdate(id, patch);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ApiParam({ name: 'id' })
  @ApiOperation({ summary: 'Admin: Delete order' })
  async remove(@Param('id') id: string) {
    return this.orders.adminRemove(id);
  }

  @Post('loyalty-discount')
  @UseGuards(JwtAuthGuard, ClientGuard)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Calculate loyalty points discount (runtime calculation only)',
    description:
      'Calculates progressive discount based on loyalty points ranges: 1KWD for 1-50 points, 2KWD for 51-100 points, 3KWD for 101-150 points, etc. Does not modify database.',
  })
  @ApiCreatedResponse({
    description: 'Loyalty discount calculated successfully',
    type: LoyaltyDiscountResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Validation error or insufficient loyalty points' })
  async calculateLoyaltyDiscount(@Body() dto: LoyaltyDiscountDto, @Req() req: any) {
    const requesterId = req.user?.id || req.user?.sub;
    // Ensure the jwt user matches the DTO userId
    if (dto.userId && requesterId && String(dto.userId) !== String(requesterId)) {
      throw { status: 403, message: 'userId mismatch with authenticated user' } as unknown;
    }
    dto.userId = requesterId || dto.userId;
    return this.orders.calculateLoyaltyDiscount(dto);
  }

  @Post('cleanup-coupon-usage')
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Admin: Clean up orphaned coupon usage records',
    description:
      'Fixes coupon usage counts that were incremented during failed order attempts. Only counts successful orders.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        userId: { type: 'string', description: 'User ID to clean up' },
        couponCode: { type: 'string', description: 'Coupon code to clean up' },
      },
      required: ['userId', 'couponCode'],
    },
  })
  async cleanupCouponUsage(@Body() body: { userId: string; couponCode: string }) {
    await this.orders.cleanupOrphanedCouponUsage(body.userId, body.couponCode);
    return {
      success: true,
      message: `Cleaned up coupon usage for user ${body.userId} and coupon ${body.couponCode}`,
    };
  }
}
