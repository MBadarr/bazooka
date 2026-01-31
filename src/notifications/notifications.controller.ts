import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  Res,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { Response } from 'express';
import { UpdateNotificationsDto } from './dto/update-notifications.dto';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { GetNotificationsDto } from './dto/get-notifications.dto';
import {
  MarkNotificationsAsReadDto,
  MarkNotificationsAsReadResponseDto,
} from './dto/mark-notifications-read.dto';
import { GetUnreadCountDto, UnreadCountResponseDto } from './dto/unread-count.dto';
import { GetNotificationsResponseDto } from './dto/notifications-response.dto';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ClientGuard } from '../auth/client.guard';
import { VendorOrAdminGuard } from '../auth/vendor-or-admin.guard';
import { ResponseMessage } from '../common/decorators/response-message.decorator';

interface AuthenticatedRequest {
  user?: {
    id?: string;
    sub?: string;
    userId?: string;
    roles?: string[];
  };
}

@ApiTags('Notifications Preferences')
@Controller('notifications-preferences')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post()
  @ApiOperation({ summary: 'Create notification preferences for authenticated client' })
  @ApiResponse({ status: 201, description: 'Notification preferences created successfully' })
  @ApiResponse({ status: 409, description: 'Notification preferences already exist for this user' })
  @ApiResponse({ status: 401, description: 'Unauthorized - Invalid or missing JWT token' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only clients can access this resource' })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, ClientGuard)
  async create(
    @Body() createNotificationDto: CreateNotificationDto,
    @Req() req: AuthenticatedRequest
  ) {
    const userId = req.user?.id || req.user?.sub;
    if (!userId) {
      throw new Error('User ID not found in JWT token');
    }
    return this.notificationsService.createNotification(userId, createNotificationDto);
  }

  @Get('order-status-notification')
  @ApiOperation({ summary: 'Get users with active order status notifications (Admin only)' })
  @ApiResponse({
    status: 200,
    description: 'Successfully retrieved users with order status notifications enabled',
  })
  @ApiResponse({ status: 404, description: 'Unable to fetch order status notifications' })
  @ApiResponse({ status: 401, description: 'Unauthorized - Invalid or missing JWT token' })
  @ApiResponse({ status: 403, description: 'Forbidden - Admin access required' })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, VendorOrAdminGuard)
  async getUsersOrderNotification() {
    return this.notificationsService.getUsersOrderStatusNotification();
  }

  @Get(':userId')
  @ApiOperation({ summary: 'Get user notification preferences (creates defaults if missing)' })
  @ApiParam({ name: 'userId', required: true, description: 'User id (Mongo ObjectId)' })
  async getByUser(@Param('userId') userId: string) {
    return this.notificationsService.getUserNotifications(userId);
  }

  @Patch(':userId')
  @ApiOperation({ summary: 'Update/toggle notification preferences for a user' })
  @ApiParam({ name: 'userId', required: true, description: 'User id (Mongo ObjectId)' })
  async updateByUser(@Param('userId') userId: string, @Body() body: UpdateNotificationsDto) {
    return this.notificationsService.updateUserNotifications(userId, body);
  }
}

@ApiTags('System Notifications')
@Controller('notifications')
export class SystemNotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({
    summary: 'Get notifications with pagination and filtering',
    description:
      'Retrieve notifications for a specific recipient with support for pagination and filtering by read status and notification type',
  })
  @ApiQuery({
    name: 'recipient_type',
    enum: ['admin', 'vendor', 'client'],
    description: 'Type of recipient',
  })
  @ApiQuery({
    name: 'recipient_id',
    type: 'string',
    description: 'ID of the recipient (MongoDB ObjectId)',
  })
  @ApiQuery({
    name: 'page',
    type: 'number',
    required: false,
    description: 'Page number (starts from 1)',
    example: 1,
  })
  @ApiQuery({
    name: 'page_size',
    type: 'number',
    required: false,
    description: 'Number of items per page (max 100)',
    example: 20,
  })
  @ApiQuery({
    name: 'is_read',
    type: 'boolean',
    required: false,
    description: 'Filter by read status',
  })
  @ApiQuery({
    name: 'notification_type',
    required: false,
    description: 'Filter by notification type',
  })
  @ApiResponse({
    status: 200,
    description: 'Notifications retrieved successfully',
    type: GetNotificationsResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Bad Request - Invalid parameters' })
  @ApiResponse({ status: 401, description: 'Unauthorized - Invalid or missing JWT token' })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ResponseMessage('Notifications retrieved successfully')
  async getNotifications(@Query() getNotificationsDto: GetNotificationsDto) {
    return this.notificationsService.getNotifications(getNotificationsDto);
  }

  @Post('mark-read')
  @ApiOperation({
    summary: 'Mark notifications as read',
    description:
      'Mark multiple notifications as read for a specific recipient. Users can only mark their own notifications.',
  })
  @ApiResponse({
    status: 200,
    description: 'Notifications marked as read successfully',
    type: MarkNotificationsAsReadResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Bad Request - Invalid notification IDs or recipient information',
  })
  @ApiResponse({ status: 401, description: 'Unauthorized - Invalid or missing JWT token' })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - Cannot mark notifications that do not belong to you',
  })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ResponseMessage('Notifications marked as read successfully')
  async markNotificationsAsRead(@Body() markReadDto: MarkNotificationsAsReadDto) {
    return this.notificationsService.markNotificationsAsRead(markReadDto);
  }

  @Get('unread-count')
  @ApiOperation({
    summary: 'Get unread notification count',
    description: 'Get the count of unread notifications for a specific recipient',
  })
  @ApiQuery({
    name: 'recipient_type',
    enum: ['admin', 'vendor', 'client'],
    description: 'Type of recipient',
  })
  @ApiQuery({
    name: 'recipient_id',
    type: 'string',
    description: 'ID of the recipient (MongoDB ObjectId)',
  })
  @ApiResponse({
    status: 200,
    description: 'Unread count retrieved successfully',
    type: UnreadCountResponseDto,
    headers: {
      'Cache-Control': {
        description: 'Cache control header for performance optimization',
        schema: { type: 'string', example: 'public, max-age=60' },
      },
    },
  })
  @ApiResponse({ status: 400, description: 'Bad Request - Invalid recipient information' })
  @ApiResponse({ status: 401, description: 'Unauthorized - Invalid or missing JWT token' })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ResponseMessage('Unread count retrieved successfully')
  async getUnreadCount(
    @Query() getUnreadCountDto: GetUnreadCountDto,
    @Res({ passthrough: true }) res: Response
  ) {
    // Set caching headers for performance optimization
    // Cache for 1 minute since unread count can change frequently
    // res.set({
    //   'Cache-Control': 'public, max-age=60, must-revalidate',
    //   Vary: 'Authorization',
    // });

    const result = await this.notificationsService.getUnreadCount(getUnreadCountDto);

    // Set ETag based on the unread count for conditional requests
    // const etag = `"unread-${getUnreadCountDto.recipient_type}-${getUnreadCountDto.recipient_id}-${result.unread_count}"`;
    // res.set('ETag', etag);

    return result;
  }
}
