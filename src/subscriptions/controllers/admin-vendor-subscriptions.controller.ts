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
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AdminOrSubAdminGuard } from '../../auth/admin-or-sub-admin.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { AdminAuditGuard } from '../guards';
import { AdminVendorSubscriptionsService } from '../services/admin-vendor-subscriptions.service';
import { AdminCreateVendorSubscriptionDto } from '../dto/admin-create-vendor-subscription.dto';
import { AdminUpdateVendorSubscriptionDto } from '../dto/admin-update-vendor-subscription.dto';
import { AdminVendorSubscriptionQueryDto } from '../dto/admin-vendor-subscription-query.dto';
import {
  AdminVendorSubscriptionResponseDto,
  AdminVendorSubscriptionListResponseDto,
  AdminVendorSubscriptionStatsDto,
} from '../dto/admin-vendor-subscription-response.dto';

@ApiTags('Admin - Vendor Subscriptions')
@Controller('admin/vendor-subscriptions')
@UseGuards(JwtAuthGuard, AdminOrSubAdminGuard, AdminAuditGuard)
@ApiBearerAuth()
export class AdminVendorSubscriptionsController {
  constructor(private readonly adminVendorSubscriptionsService: AdminVendorSubscriptionsService) {}

  @Post()
  @ApiOperation({
    summary: 'Create a new vendor subscription',
    description: 'Create a new subscription for a vendor. Admin only operation.',
  })
  @ApiResponse({
    status: 201,
    description: 'Vendor subscription created successfully',
    type: AdminVendorSubscriptionResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - validation failed or invalid data',
  })
  @ApiResponse({
    status: 404,
    description: 'Subscription plan not found',
  })
  @ApiResponse({
    status: 409,
    description: 'Conflict - vendor already has an active subscription',
  })
  @ResponseMessage('Vendor subscription created successfully')
  async create(
    @Body() createDto: AdminCreateVendorSubscriptionDto,
    @Request() req: { user: { id: string } }
  ): Promise<AdminVendorSubscriptionResponseDto> {
    return this.adminVendorSubscriptionsService.create(createDto, req.user.id);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all vendor subscriptions',
    description:
      'Retrieve all vendor subscriptions with filtering, sorting, and pagination options.',
  })
  @ApiResponse({
    status: 200,
    description: 'Vendor subscriptions retrieved successfully',
    type: AdminVendorSubscriptionListResponseDto,
  })
  @ApiQuery({ type: AdminVendorSubscriptionQueryDto })
  @ResponseMessage('Vendor subscriptions retrieved successfully')
  async findAll(
    @Query() query: AdminVendorSubscriptionQueryDto
  ): Promise<AdminVendorSubscriptionListResponseDto> {
    return this.adminVendorSubscriptionsService.findAll(query);
  }

  @Get('stats')
  @ApiOperation({
    summary: 'Get vendor subscription statistics',
    description:
      'Get comprehensive statistics about vendor subscriptions including MRR, churn rate, etc.',
  })
  @ApiResponse({
    status: 200,
    description: 'Subscription statistics retrieved successfully',
    type: AdminVendorSubscriptionStatsDto,
  })
  @ResponseMessage('Subscription statistics retrieved successfully')
  async getStats(): Promise<AdminVendorSubscriptionStatsDto> {
    return this.adminVendorSubscriptionsService.getStats();
  }

  @Get('vendor/:vendorId')
  @ApiOperation({
    summary: 'Get subscriptions for a specific vendor',
    description: 'Retrieve all subscriptions for a specific vendor.',
  })
  @ApiParam({
    name: 'vendorId',
    description: 'Vendor ID',
    example: '507f1f77bcf86cd799439011',
  })
  @ApiQuery({ type: AdminVendorSubscriptionQueryDto })
  @ApiResponse({
    status: 200,
    description: 'Vendor subscriptions retrieved successfully',
    type: AdminVendorSubscriptionListResponseDto,
  })
  @ResponseMessage('Vendor subscriptions retrieved successfully')
  async findByVendor(
    @Param('vendorId') vendorId: string,
    @Query() query: AdminVendorSubscriptionQueryDto
  ): Promise<AdminVendorSubscriptionListResponseDto> {
    const queryWithVendor = { ...query, vendor_id: vendorId };
    return this.adminVendorSubscriptionsService.findAll(queryWithVendor);
  }

  @Get('plan/:planId')
  @ApiOperation({
    summary: 'Get subscriptions for a specific plan',
    description: 'Retrieve all subscriptions for a specific subscription plan.',
  })
  @ApiParam({
    name: 'planId',
    description: 'Subscription Plan ID',
    example: '507f1f77bcf86cd799439012',
  })
  @ApiQuery({ type: AdminVendorSubscriptionQueryDto })
  @ApiResponse({
    status: 200,
    description: 'Plan subscriptions retrieved successfully',
    type: AdminVendorSubscriptionListResponseDto,
  })
  @ResponseMessage('Plan subscriptions retrieved successfully')
  async findByPlan(
    @Param('planId') planId: string,
    @Query() query: AdminVendorSubscriptionQueryDto
  ): Promise<AdminVendorSubscriptionListResponseDto> {
    const queryWithPlan = { ...query, plan_id: planId };
    return this.adminVendorSubscriptionsService.findAll(queryWithPlan);
  }

  @Get('status/:status')
  @ApiOperation({
    summary: 'Get subscriptions by status',
    description: 'Retrieve all subscriptions with a specific status.',
  })
  @ApiParam({
    name: 'status',
    description: 'Subscription Status',
    enum: ['trialing', 'active', 'past_due', 'canceled', 'expired', 'paused'],
    example: 'active',
  })
  @ApiQuery({ type: AdminVendorSubscriptionQueryDto })
  @ApiResponse({
    status: 200,
    description: 'Subscriptions retrieved successfully',
    type: AdminVendorSubscriptionListResponseDto,
  })
  @ResponseMessage('Subscriptions retrieved successfully')
  async findByStatus(
    @Param('status') status: string,
    @Query() query: AdminVendorSubscriptionQueryDto
  ): Promise<AdminVendorSubscriptionListResponseDto> {
    const queryWithStatus = { ...query, status: status as any };
    return this.adminVendorSubscriptionsService.findAll(queryWithStatus);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get a vendor subscription by ID',
    description: 'Retrieve a specific vendor subscription by its ID.',
  })
  @ApiParam({
    name: 'id',
    description: 'Vendor Subscription ID',
    example: '507f1f77bcf86cd799439013',
  })
  @ApiQuery({
    name: 'include_vendor',
    required: false,
    type: Boolean,
    description: 'Include vendor details in response',
  })
  @ApiQuery({
    name: 'include_plan',
    required: false,
    type: Boolean,
    description: 'Include plan details in response',
  })
  @ApiResponse({
    status: 200,
    description: 'Vendor subscription retrieved successfully',
    type: AdminVendorSubscriptionResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - invalid subscription ID',
  })
  @ApiResponse({
    status: 404,
    description: 'Vendor subscription not found',
  })
  @ResponseMessage('Vendor subscription retrieved successfully')
  async findOne(
    @Param('id') id: string,
    @Query('include_vendor') includeVendor?: boolean,
    @Query('include_plan') includePlan?: boolean
  ): Promise<AdminVendorSubscriptionResponseDto> {
    return this.adminVendorSubscriptionsService.findOne(
      id,
      includeVendor || false,
      includePlan || false
    );
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update a vendor subscription',
    description: 'Update an existing vendor subscription. Admin only operation.',
  })
  @ApiParam({
    name: 'id',
    description: 'Vendor Subscription ID',
    example: '507f1f77bcf86cd799439013',
  })
  @ApiResponse({
    status: 200,
    description: 'Vendor subscription updated successfully',
    type: AdminVendorSubscriptionResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - validation failed or invalid subscription ID',
  })
  @ApiResponse({
    status: 404,
    description: 'Vendor subscription or new plan not found',
  })
  @ResponseMessage('Vendor subscription updated successfully')
  async update(
    @Param('id') id: string,
    @Body() updateDto: AdminUpdateVendorSubscriptionDto,
    @Request() req: { user: { id: string } }
  ): Promise<AdminVendorSubscriptionResponseDto> {
    return this.adminVendorSubscriptionsService.update(id, updateDto, req.user.id);
  }

  @Patch(':id/status/:status')
  @ApiOperation({
    summary: 'Update subscription status',
    description: 'Update the status of a vendor subscription.',
  })
  @ApiParam({
    name: 'id',
    description: 'Vendor Subscription ID',
    example: '507f1f77bcf86cd799439013',
  })
  @ApiParam({
    name: 'status',
    description: 'New Status',
    enum: ['trialing', 'active', 'past_due', 'canceled', 'expired', 'paused'],
    example: 'active',
  })
  @ApiResponse({
    status: 200,
    description: 'Subscription status updated successfully',
    type: AdminVendorSubscriptionResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - invalid subscription ID or status',
  })
  @ApiResponse({
    status: 404,
    description: 'Vendor subscription not found',
  })
  @ResponseMessage('Subscription status updated successfully')
  async updateStatus(
    @Param('id') id: string,
    @Param('status') status: string,
    @Request() req: { user: { id: string } }
  ): Promise<AdminVendorSubscriptionResponseDto> {
    return this.adminVendorSubscriptionsService.update(id, { status: status as any }, req.user.id);
  }

  @Patch(':id/cancel')
  @ApiOperation({
    summary: 'Cancel a vendor subscription',
    description: 'Cancel a vendor subscription with optional reason.',
  })
  @ApiParam({
    name: 'id',
    description: 'Vendor Subscription ID',
    example: '507f1f77bcf86cd799439013',
  })
  @ApiResponse({
    status: 200,
    description: 'Subscription canceled successfully',
    type: AdminVendorSubscriptionResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - invalid subscription ID',
  })
  @ApiResponse({
    status: 404,
    description: 'Vendor subscription not found',
  })
  @ResponseMessage('Subscription canceled successfully')
  async cancel(
    @Param('id') id: string,
    @Body() body: { reason?: string; cancel_at_period_end?: boolean },
    @Request() req: { user: { id: string } }
  ): Promise<AdminVendorSubscriptionResponseDto> {
    const updateData: AdminUpdateVendorSubscriptionDto = {
      status: 'canceled' as any,
      cancellation_requested_at: new Date().toISOString(),
      cancellation_reason: body.reason,
    };

    if (body.cancel_at_period_end !== undefined) {
      updateData.cancel_at_period_end = body.cancel_at_period_end;
    }

    return this.adminVendorSubscriptionsService.update(id, updateData, req.user.id);
  }

  @Patch(':id/reactivate')
  @ApiOperation({
    summary: 'Reactivate a canceled subscription',
    description: 'Reactivate a canceled or expired subscription.',
  })
  @ApiParam({
    name: 'id',
    description: 'Vendor Subscription ID',
    example: '507f1f77bcf86cd799439013',
  })
  @ApiResponse({
    status: 200,
    description: 'Subscription reactivated successfully',
    type: AdminVendorSubscriptionResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - invalid subscription ID',
  })
  @ApiResponse({
    status: 404,
    description: 'Vendor subscription not found',
  })
  @ResponseMessage('Subscription reactivated successfully')
  async reactivate(
    @Param('id') id: string,
    @Request() req: { user: { id: string } }
  ): Promise<AdminVendorSubscriptionResponseDto> {
    const now = new Date();
    const nextMonth = new Date(now);
    nextMonth.setMonth(nextMonth.getMonth() + 1);

    const updateData: AdminUpdateVendorSubscriptionDto = {
      status: 'active' as any,
      cancel_at_period_end: false,
      cancellation_requested_at: undefined,
      cancellation_reason: undefined,
      current_period_start: now.toISOString(),
      current_period_end: nextMonth.toISOString(),
      next_billing_date: nextMonth.toISOString(),
      failed_payment_count: 0,
      grace_period_end: undefined,
    };

    return this.adminVendorSubscriptionsService.update(id, updateData, req.user.id);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a vendor subscription',
    description: 'Permanently delete a vendor subscription. This action cannot be undone.',
  })
  @ApiParam({
    name: 'id',
    description: 'Vendor Subscription ID',
    example: '507f1f77bcf86cd799439013',
  })
  @ApiResponse({
    status: 200,
    description: 'Vendor subscription deleted successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - invalid subscription ID',
  })
  @ApiResponse({
    status: 404,
    description: 'Vendor subscription not found',
  })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Vendor subscription deleted successfully')
  async remove(@Param('id') id: string, @Request() req: { user: { id: string } }): Promise<void> {
    return this.adminVendorSubscriptionsService.remove(id, req.user.id);
  }

  @Post('bulk-update')
  @ApiOperation({
    summary: 'Bulk update vendor subscriptions',
    description: 'Update multiple vendor subscriptions at once.',
  })
  @ApiResponse({
    status: 200,
    description: 'Bulk update completed successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - invalid data',
  })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Bulk update completed successfully')
  async bulkUpdate(
    @Body()
    body: {
      subscription_ids: string[];
      updates: AdminUpdateVendorSubscriptionDto;
    },
    @Request() req: { user: { id: string } }
  ): Promise<{ updated_count: number; errors: any[] }> {
    const { subscription_ids, updates } = body;
    const results = [];
    const errors = [];

    for (const id of subscription_ids) {
      try {
        await this.adminVendorSubscriptionsService.update(id, updates, req.user.id);
        results.push(id);
      } catch (error) {
        errors.push({
          subscription_id: id,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return {
      updated_count: results.length,
      errors,
    };
  }
}
