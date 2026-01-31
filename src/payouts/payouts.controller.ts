import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  NotFoundException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBearerAuth,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
} from '@nestjs/swagger';
import { PayoutsService } from './payouts.service';
import { CreatePayoutDto } from './dto/create-payout.dto';
import { UpdatePayoutDto } from './dto/update-payout.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { VendorGuard } from '../auth/vendor.guard';
import { AdminOrSubAdminGuard } from '../auth/admin-or-sub-admin.guard';

@ApiTags('Payouts')
@Controller('payouts')
export class PayoutsController {
  constructor(private readonly payoutsService: PayoutsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, VendorGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a new payout (Vendor only)' })
  @ApiResponse({ status: 201, description: 'Payout created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor role' })
  async create(@Body() createPayoutDto: CreatePayoutDto, @Req() req: any) {
    const userId = req.user?.sub || req.user?.id;
    if (!userId) {
      throw new NotFoundException('User ID not found in token');
    }
    return this.payoutsService.create(createPayoutDto, userId);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get all payouts for the authenticated vendor' })
  @ApiResponse({ status: 200, description: 'Payouts retrieved successfully' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor role' })
  async findAll(@Req() req: any) {
    const userId = req.user?.sub || req.user?.id;
    if (!userId) {
      throw new NotFoundException('User ID not found in token');
    }

    return this.payoutsService.findByUserId(userId);
  }

  @Get('all')
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get all payout records (Admin/SubAdmin only)' })
  @ApiResponse({ status: 200, description: 'All payouts retrieved successfully' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  async findAllPayouts() {
    return this.payoutsService.findAll();
  }

  @Get('stats')
  @UseGuards(JwtAuthGuard, VendorGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get payout statistics for authenticated vendor' })
  @ApiResponse({ status: 200, description: 'Payout statistics retrieved successfully' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor role' })
  async getStats(@Req() req: any) {
    const userId = req.user?.sub || req.user?.id;
    if (!userId) {
      throw new NotFoundException('User ID not found in token');
    }
    return this.payoutsService.getPayoutStatsByUserId(userId);
  }

  @Get('admin/stats')
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get admin payout statistics across all vendors (Admin/SubAdmin only)' })
  @ApiResponse({ status: 200, description: 'Admin payout statistics retrieved successfully' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  async getAdminStats() {
    return this.payoutsService.getAdminStats();
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get a payout by ID (Vendor only)' })
  @ApiParam({ name: 'id', description: 'Payout ID' })
  @ApiResponse({ status: 200, description: 'Payout retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Payout not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor role' })
  findOne(@Param('id') id: string) {
    return this.payoutsService.findOne(id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Approve/Update a payout (Admin/SubAdmin only)' })
  @ApiParam({ name: 'id', description: 'Payout ID' })
  @ApiResponse({ status: 200, description: 'Payout updated successfully' })
  @ApiResponse({ status: 404, description: 'Payout not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  update(@Param('id') id: string, @Body() updatePayoutDto: UpdatePayoutDto) {
    return this.payoutsService.update(id, updatePayoutDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, VendorGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a payout (Vendor only)' })
  @ApiParam({ name: 'id', description: 'Payout ID' })
  @ApiResponse({ status: 204, description: 'Payout deleted successfully' })
  @ApiResponse({ status: 404, description: 'Payout not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor role' })
  remove(@Param('id') id: string) {
    return this.payoutsService.remove(id);
  }
}
