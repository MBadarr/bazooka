import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AdminKycConfigurationsService } from './admin-kyc-configurations.service';
import { CreateAdminKycConfigurationDto } from './dto/create-admin-kyc-configuration.dto';
import { UpdateAdminKycConfigurationDto } from './dto/update-admin-kyc-configuration.dto';
import { AdminKycConfigurationResponseDto } from './dto/admin-kyc-configuration-response.dto';
import { PaginationDto } from './dto/pagination.dto';
import { AdminKycConfigurationListResponseDto } from './dto/admin-kyc-configuration-list-response.dto';
import { AdminOrSubAdminGuard } from '../auth/admin-or-sub-admin.guard';
import { VendorOrAdminGuard } from '../auth/vendor-or-admin.guard';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@ApiTags('Admin KYC Configurations')
@ApiBearerAuth()
@Controller('admin-kyc-configurations')
export class AdminKycConfigurationsController {
  constructor(private readonly adminKycConfigurationsService: AdminKycConfigurationsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiOperation({ summary: 'Create a new admin KYC configuration' })
  @ApiResponse({
    status: 201,
    description: 'Admin KYC configuration created successfully',
    type: AdminKycConfigurationResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Admin access required' })
  async create(
    @Body() createAdminKycConfigurationDto: CreateAdminKycConfigurationDto,
    @Request() req: any
  ): Promise<any> {
    const userId = req.user.id;
    return await this.adminKycConfigurationsService.create(createAdminKycConfigurationDto, userId);
  }

  @Get()
  @UseGuards(JwtAuthGuard, VendorOrAdminGuard)
  @ApiOperation({ summary: 'Get all admin KYC configurations with pagination' })
  @ApiResponse({
    status: 200,
    description: 'Paginated list of admin KYC configurations',
    type: AdminKycConfigurationListResponseDto,
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - Vendor, Admin, or Sub-Admin access required',
  })
  async findAll(
    @Query() paginationDto: PaginationDto
  ): Promise<AdminKycConfigurationListResponseDto> {
    return await this.adminKycConfigurationsService.findAllPaginated(paginationDto);
  }

  @Get('active')
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiOperation({ summary: 'Get all active admin KYC configurations' })
  @ApiResponse({
    status: 200,
    description: 'List of active admin KYC configurations',
    type: [AdminKycConfigurationResponseDto],
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Admin access required' })
  async findActive(): Promise<any[]> {
    return await this.adminKycConfigurationsService.findActive();
  }

  @Get('required')
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiOperation({ summary: 'Get all required admin KYC configurations' })
  @ApiResponse({
    status: 200,
    description: 'List of required admin KYC configurations',
    type: [AdminKycConfigurationResponseDto],
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Admin access required' })
  async findRequired(): Promise<any[]> {
    return await this.adminKycConfigurationsService.findRequired();
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiOperation({ summary: 'Get admin KYC configuration by ID' })
  @ApiResponse({
    status: 200,
    description: 'Admin KYC configuration found',
    type: AdminKycConfigurationResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Bad request - Invalid ID format' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Admin access required' })
  @ApiResponse({ status: 404, description: 'Admin KYC configuration not found' })
  async findOne(@Param('id') id: string): Promise<any> {
    return await this.adminKycConfigurationsService.findOne(id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiOperation({ summary: 'Update admin KYC configuration by ID' })
  @ApiResponse({
    status: 200,
    description: 'Admin KYC configuration updated successfully',
    type: AdminKycConfigurationResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Bad request - Invalid ID format' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Admin access required' })
  @ApiResponse({ status: 404, description: 'Admin KYC configuration not found' })
  async update(
    @Param('id') id: string,
    @Body() updateAdminKycConfigurationDto: UpdateAdminKycConfigurationDto
  ): Promise<any> {
    return await this.adminKycConfigurationsService.update(id, updateAdminKycConfigurationDto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete admin KYC configuration by ID' })
  @ApiResponse({ status: 204, description: 'Admin KYC configuration deleted successfully' })
  @ApiResponse({ status: 400, description: 'Bad request - Invalid ID format' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Admin access required' })
  @ApiResponse({ status: 404, description: 'Admin KYC configuration not found' })
  async remove(@Param('id') id: string): Promise<void> {
    return await this.adminKycConfigurationsService.remove(id);
  }

  @Patch(':id/toggle-active')
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiOperation({ summary: 'Toggle active status of admin KYC configuration' })
  @ApiResponse({
    status: 200,
    description: 'Active status toggled successfully',
    type: AdminKycConfigurationResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Bad request - Invalid ID format' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Admin access required' })
  @ApiResponse({ status: 404, description: 'Admin KYC configuration not found' })
  async toggleActive(@Param('id') id: string): Promise<any> {
    return await this.adminKycConfigurationsService.toggleActive(id);
  }

  @Patch(':id/toggle-required')
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiOperation({ summary: 'Toggle required status of admin KYC configuration' })
  @ApiResponse({
    status: 200,
    description: 'Required status toggled successfully',
    type: AdminKycConfigurationResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Bad request - Invalid ID format' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Admin access required' })
  @ApiResponse({ status: 404, description: 'Admin KYC configuration not found' })
  async toggleRequired(@Param('id') id: string): Promise<any> {
    return await this.adminKycConfigurationsService.toggleRequired(id);
  }
}
