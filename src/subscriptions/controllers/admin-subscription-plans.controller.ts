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
import { SubscriptionPlansService } from '../services/subscription-plans.service';
import { CreateSubscriptionPlanDto } from '../dto/create-subscription-plan.dto';
import { UpdateSubscriptionPlanDto } from '../dto/update-subscription-plan.dto';
import { SubscriptionPlanQueryDto } from '../dto/subscription-plan-query.dto';
import { SubscriptionPlan } from '../schemas/subscription-plan.schema';

@ApiTags('Admin - Subscription Plans')
@Controller('admin/subscription-plans')
@UseGuards(JwtAuthGuard, AdminOrSubAdminGuard, AdminAuditGuard)
@ApiBearerAuth()
export class AdminSubscriptionPlansController {
  constructor(private readonly subscriptionPlansService: SubscriptionPlansService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new subscription plan' })
  @ApiResponse({
    status: 201,
    description: 'Subscription plan created successfully',
    type: SubscriptionPlan,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - validation failed or business rule violation',
  })
  @ApiResponse({
    status: 409,
    description: 'Conflict - plan with slug already exists',
  })
  @ResponseMessage('Subscription plan created successfully')
  async create(
    @Body() createSubscriptionPlanDto: CreateSubscriptionPlanDto,
    @Request() req: { user: { id: string } }
  ): Promise<SubscriptionPlan> {
    return this.subscriptionPlansService.create(createSubscriptionPlanDto, req.user.id);
  }

  @Get()
  @ApiOperation({ summary: 'Get all subscription plans with filtering and sorting' })
  @ApiResponse({
    status: 200,
    description: 'Subscription plans retrieved successfully',
    type: [SubscriptionPlan],
  })
  @ApiQuery({ type: SubscriptionPlanQueryDto })
  @ResponseMessage('Subscription plans retrieved successfully')
  async findAll(@Query() query: SubscriptionPlanQueryDto): Promise<SubscriptionPlan[]> {
    return this.subscriptionPlansService.findAll(query);
  }

  @Get('active')
  @ApiOperation({ summary: 'Get all active subscription plans' })
  @ApiResponse({
    status: 200,
    description: 'Active subscription plans retrieved successfully',
    type: [SubscriptionPlan],
  })
  @ResponseMessage('Active subscription plans retrieved successfully')
  async findActive(): Promise<SubscriptionPlan[]> {
    return this.subscriptionPlansService.findActive();
  }

  @Get('type/:planType')
  @ApiOperation({ summary: 'Get subscription plans by type' })
  @ApiParam({
    name: 'planType',
    enum: ['basic', 'premium', 'enterprise', 'custom'],
    description: 'Plan type to filter by',
  })
  @ApiResponse({
    status: 200,
    description: 'Subscription plans retrieved successfully',
    type: [SubscriptionPlan],
  })
  @ResponseMessage('Subscription plans retrieved successfully')
  async findByType(@Param('planType') planType: string): Promise<SubscriptionPlan[]> {
    return this.subscriptionPlansService.findByType(planType);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a subscription plan by ID' })
  @ApiParam({ name: 'id', description: 'Subscription plan ID' })
  @ApiResponse({
    status: 200,
    description: 'Subscription plan retrieved successfully',
    type: SubscriptionPlan,
  })
  @ApiResponse({
    status: 404,
    description: 'Subscription plan not found',
  })
  @ResponseMessage('Subscription plan retrieved successfully')
  async findOne(@Param('id') id: string): Promise<SubscriptionPlan> {
    return this.subscriptionPlansService.findOne(id);
  }

  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get a subscription plan by slug' })
  @ApiParam({ name: 'slug', description: 'Subscription plan slug' })
  @ApiResponse({
    status: 200,
    description: 'Subscription plan retrieved successfully',
    type: SubscriptionPlan,
  })
  @ApiResponse({
    status: 404,
    description: 'Subscription plan not found',
  })
  @ResponseMessage('Subscription plan retrieved successfully')
  async findBySlug(@Param('slug') slug: string): Promise<SubscriptionPlan> {
    return this.subscriptionPlansService.findBySlug(slug);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a subscription plan' })
  @ApiParam({ name: 'id', description: 'Subscription plan ID' })
  @ApiResponse({
    status: 200,
    description: 'Subscription plan updated successfully',
    type: SubscriptionPlan,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - validation failed or business rule violation',
  })
  @ApiResponse({
    status: 404,
    description: 'Subscription plan not found',
  })
  @ResponseMessage('Subscription plan updated successfully')
  async update(
    @Param('id') id: string,
    @Body() updateSubscriptionPlanDto: UpdateSubscriptionPlanDto,
    @Request() req: { user: { id: string } }
  ): Promise<SubscriptionPlan> {
    return this.subscriptionPlansService.update(id, updateSubscriptionPlanDto, req.user.id);
  }

  @Patch(':id/toggle-status')
  @ApiOperation({ summary: 'Toggle subscription plan status (active/inactive)' })
  @ApiParam({ name: 'id', description: 'Subscription plan ID' })
  @ApiResponse({
    status: 200,
    description: 'Subscription plan status toggled successfully',
    type: SubscriptionPlan,
  })
  @ApiResponse({
    status: 404,
    description: 'Subscription plan not found',
  })
  @ResponseMessage('Subscription plan status toggled successfully')
  async toggleStatus(
    @Param('id') id: string,
    @Request() req: { user: { id: string } }
  ): Promise<SubscriptionPlan> {
    return this.subscriptionPlansService.toggleStatus(id, req.user.id);
  }

  @Patch(':id/archive')
  @ApiOperation({ summary: 'Archive a subscription plan (soft delete)' })
  @ApiParam({ name: 'id', description: 'Subscription plan ID' })
  @ApiResponse({
    status: 200,
    description: 'Subscription plan archived successfully',
    type: SubscriptionPlan,
  })
  @ApiResponse({
    status: 404,
    description: 'Subscription plan not found',
  })
  @ResponseMessage('Subscription plan archived successfully')
  async archive(
    @Param('id') id: string,
    @Request() req: { user: { id: string } }
  ): Promise<SubscriptionPlan> {
    return this.subscriptionPlansService.archive(id, req.user.id);
  }

  @Post('sort-orders')
  @ApiOperation({ summary: 'Update sort orders for multiple subscription plans' })
  @ApiResponse({
    status: 200,
    description: 'Sort orders updated successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - invalid sort order data',
  })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Sort orders updated successfully')
  async updateSortOrders(
    @Body() sortUpdates: Array<{ id: string; sort_order: number }>,
    @Request() req: { user: { id: string } }
  ): Promise<void> {
    return this.subscriptionPlansService.updateSortOrders(sortUpdates, req.user.id);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a subscription plan (hard delete)',
    description:
      'Permanently deletes a subscription plan. Only allowed if no active subscriptions exist for this plan.',
  })
  @ApiParam({ name: 'id', description: 'Subscription plan ID' })
  @ApiResponse({
    status: 200,
    description: 'Subscription plan deleted successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Bad request - cannot delete plan with active subscriptions',
  })
  @ApiResponse({
    status: 404,
    description: 'Subscription plan not found',
  })
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Subscription plan deleted successfully')
  async remove(@Param('id') id: string): Promise<void> {
    return this.subscriptionPlansService.remove(id);
  }
}
