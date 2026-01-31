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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AppNotificationsService } from './app-notifications.service';
import { CreateAppNotificationDto } from './dto/create-app-notification.dto';
import { UpdateAppNotificationDto } from './dto/update-app-notification.dto';
import { PaginationDto } from './dto/pagination.dto';
import { TargetAudience, NotificationStatus } from './schemas/app-notification.schema';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminOrSubAdminGuard } from '../auth/admin-or-sub-admin.guard';

@Controller('app-notifications')
@ApiTags('App Notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
export class AppNotificationsController {
  constructor(private readonly appNotificationsService: AppNotificationsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new app notification' })
  @ApiResponse({ status: 201, description: 'Notification created successfully' })
  create(@Body() createAppNotificationDto: CreateAppNotificationDto) {
    return this.appNotificationsService.create(createAppNotificationDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all app notifications with pagination' })
  @ApiResponse({ status: 200, description: 'Notifications retrieved successfully' })
  findAll(
    @Query() paginationDto: PaginationDto,
    @Query('targetAudience') targetAudience?: TargetAudience,
    @Query('status') status?: NotificationStatus
  ) {
    const { page = 1, perPage = 10 } = paginationDto;

    if (targetAudience) {
      return this.appNotificationsService.findByTargetAudience(targetAudience, page, perPage);
    }
    if (status) {
      return this.appNotificationsService.findByStatus(status, page, perPage);
    }
    return this.appNotificationsService.findAll(page, perPage);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a specific app notification by ID' })
  @ApiResponse({ status: 200, description: 'Notification retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Notification not found' })
  findOne(@Param('id') id: string) {
    return this.appNotificationsService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update an app notification' })
  @ApiResponse({ status: 200, description: 'Notification updated successfully' })
  @ApiResponse({ status: 404, description: 'Notification not found' })
  update(@Param('id') id: string, @Body() updateAppNotificationDto: UpdateAppNotificationDto) {
    return this.appNotificationsService.update(id, updateAppNotificationDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an app notification' })
  @ApiResponse({ status: 200, description: 'Notification deleted successfully' })
  @ApiResponse({ status: 404, description: 'Notification not found' })
  remove(@Param('id') id: string) {
    return this.appNotificationsService.remove(id);
  }

  @Post(':id/send')
  @ApiOperation({ summary: 'Send an app notification' })
  @ApiResponse({ status: 200, description: 'Notification sent successfully' })
  @ApiResponse({ status: 404, description: 'Notification not found' })
  sendNotification(@Param('id') id: string) {
    return this.appNotificationsService.sendNotification(id);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel an app notification' })
  @ApiResponse({ status: 200, description: 'Notification cancelled successfully' })
  @ApiResponse({ status: 404, description: 'Notification not found' })
  cancelNotification(@Param('id') id: string) {
    return this.appNotificationsService.cancelNotification(id);
  }
}
