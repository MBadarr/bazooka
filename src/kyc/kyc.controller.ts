import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
  UsePipes,
  ValidationPipe,
  Req,
  Delete,
  ForbiddenException,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
} from '@nestjs/swagger';
import { KycService } from './kyc.service';
import { CreateKycDto } from './dto/create-kyc.dto';
import { UpdateKycDto } from './dto/update-kyc.dto';
import { ApproveKycDto } from './dto/approve-kyc.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { VendorGuard } from '../auth/vendor.guard';
import { AdminOrSubAdminGuard } from '../auth/admin-or-sub-admin.guard';
import { KycStatus } from './schemas/kyc.schema';
import { Messages } from '../common/constants/messages';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { BadRequestException, NotFoundException } from '@nestjs/common';
@ApiTags('KYC')
@Controller('kyc')
export class KycController {
  constructor(private readonly kycService: KycService) {}

  @Post()
  @ApiOperation({ summary: 'Create KYC record (vendor only)' })
  @ApiBearerAuth()
  @ApiCreatedResponse({ description: 'KYC record created' })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @UseGuards(JwtAuthGuard, VendorGuard)
  @ResponseMessage(Messages.CREATE_SUCCESS)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async createKyc(@Body() dto: CreateKycDto, @Req() req: any) {
    return this.kycService.create(dto, req.user.id);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Update KYC (vendor only) - automatically moves KYC and vendor status to PENDING for re-verification',
  })
  @ApiParam({ name: 'id', required: true, description: 'KYC id' })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Updated KYC' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @UseGuards(JwtAuthGuard, VendorGuard)
  @ResponseMessage(Messages.UPDATE_SUCCESS)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async updateKyc(@Param('id') id: string, @Body() dto: UpdateKycDto, @Req() req: any) {
    try {
      return await this.kycService.updateKyc(id, dto, req.user.id);
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new BadRequestException(Messages.UPDATE_FAILURE);
    }
  }

  @Get()
  @ApiOperation({ summary: 'List KYC records (Admin & Sub Admins only)' })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Array of KYC records' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async listKyc(@Req() req: any) {
    const roles: string[] = req.user?.roles || [];
    let kycRecords;

    if (Array.isArray(roles) && (roles.includes('admin') || roles.includes('sub_admin'))) {
      kycRecords = await this.kycService.listAll();
    } else {
      // Vendor can view their own KYCs only
      kycRecords = await this.kycService.listKyc(req.user.id);
    }

    // Trigger status update for all KYC records
    if (kycRecords && kycRecords.length > 0) {
      for (const kycRecord of kycRecords) {
        const kycId = kycRecord._id || kycRecord.id;
        if (kycId) {
          await this.kycService.updateOverallKycStatus(kycId);
        }
      }

      // Fetch updated data after status updates
      if (Array.isArray(roles) && (roles.includes('admin') || roles.includes('sub_admin'))) {
        kycRecords = await this.kycService.listAll();
      } else {
        kycRecords = await this.kycService.listKyc(req.user.id);
      }
    }

    return kycRecords;
  }

  @Get('user/:userId')
  @ApiOperation({ summary: 'Get KYC record by user ID (vendor only)' })
  @ApiParam({
    name: 'userId',
    required: true,
    description: 'User ID',
    example: '60f6c3f4e1a3b2c4d5e6f789',
  })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Array of KYC records for the specified user' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor role' })
  @UseGuards(JwtAuthGuard, VendorGuard)
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async getKycByUserId(@Param('userId') userId: string, @Req() req: any) {
    // Ensure vendor can only access their own KYC records
    const userRoles = req.user?.roles || [];
    if (Array.isArray(userRoles) && userRoles.includes('vendor')) {
      // For vendors, validate that they can only access their own KYC
      if (req.user.id !== userId) {
        throw new ForbiddenException('You can only access your own KYC records');
      }
      return this.kycService.listKycByUserId(userId);
    }
    throw new ForbiddenException('Only vendors can access this resource');
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete KYC by id (Admin & Sub Admins only)' })
  @ApiParam({ name: 'id', required: true, description: 'KYC id' })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'KYC deleted' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ResponseMessage(Messages.DELETE_SUCCESS)
  async deleteKyc(@Param('id') id: string) {
    return this.kycService.deleteKycAsAdmin(id);
  }

  @Patch(':id/approve')
  @ApiOperation({ summary: 'Approve/Reject KYC (Admin & Sub Admins only)' })
  @ApiParam({ name: 'id', required: true, description: 'KYC id' })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Updated KYC' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ResponseMessage(Messages.UPDATE_SUCCESS)
  async approve(@Param('id') id: string, @Body() body: ApproveKycDto) {
    return this.kycService.approve(id, body.status as KycStatus);
  }
}
