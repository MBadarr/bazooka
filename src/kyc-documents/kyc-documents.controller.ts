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
import { KycDocumentsService } from './kyc-documents.service';
import {
  CreateKycDocumentsDto,
  UpdateKycDocumentsDto,
  ApproveKycDocumentsDto,
  SubmitKycDocumentsDto,
} from './dto/kyc-documents.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { VendorGuard } from '../auth/vendor.guard';
import { AdminOrSubAdminGuard } from '../auth/admin-or-sub-admin.guard';
import { KycDocumentsStatus } from './schemas/kyc-documents.schema';
import { Messages } from '../common/constants/messages';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import { BadRequestException, NotFoundException } from '@nestjs/common';

@ApiTags('KYC Documents')
@Controller('kyc-documents')
export class KycDocumentsController {
  constructor(private readonly kycDocumentsService: KycDocumentsService) {}

  @Get('debug/admin-users')
  @ApiOperation({ summary: 'Debug endpoint to check admin users (for testing notifications)' })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Admin users debug information' })
  @UseGuards(JwtAuthGuard)
  async debugAdminUsers() {
    return this.kycDocumentsService.debugAdminUsers();
  }

  @Post('submit')
  @ApiOperation({ summary: 'Submit KYC documents for verification (Next Step endpoint)' })
  @ApiBearerAuth()
  @ApiCreatedResponse({ description: 'KYC documents submitted successfully' })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @UseGuards(JwtAuthGuard, VendorGuard)
  @ResponseMessage(Messages.CREATE_SUCCESS)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async submitKycDocuments(@Body() dto: SubmitKycDocumentsDto, @Req() req: any) {
    console.log('Testing ------------------------- ');
    return this.kycDocumentsService.submitKycDocuments(dto, req.user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Create KYC document (vendor only)' })
  @ApiBearerAuth()
  @ApiCreatedResponse({ description: 'KYC document created' })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @UseGuards(JwtAuthGuard, VendorGuard)
  @ResponseMessage(Messages.CREATE_SUCCESS)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async createKycDocument(@Body() dto: CreateKycDocumentsDto, @Req() req: any) {
    return this.kycDocumentsService.create(dto, req.user.id);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Update KYC document (vendor only) - automatically moves status to PENDING for re-verification',
  })
  @ApiParam({ name: 'id', required: true, description: 'KYC document id' })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Updated KYC document' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @UseGuards(JwtAuthGuard, VendorGuard)
  @ResponseMessage(Messages.UPDATE_SUCCESS)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async updateKycDocument(
    @Param('id') id: string,
    @Body() dto: UpdateKycDocumentsDto,
    @Req() req: any
  ) {
    try {
      return await this.kycDocumentsService.update(id, dto, req.user.id);
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new BadRequestException(Messages.UPDATE_FAILURE);
    }
  }

  @Get()
  @ApiOperation({ summary: 'List KYC documents (Admin & Sub Admins only)' })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Array of KYC documents' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async listKycDocuments(@Req() req: any) {
    const roles: string[] = req.user?.roles || [];
    if (Array.isArray(roles) && (roles.includes('admin') || roles.includes('sub_admin'))) {
      return this.kycDocumentsService.listAll();
    }
    // Vendor can view their own KYC documents only
    return this.kycDocumentsService.listByUserId(req.user.id);
  }

  @Get('user')
  @ApiOperation({ summary: 'Get KYC documents for authenticated user (vendor only)' })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Array of KYC documents for the authenticated user' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor role' })
  @UseGuards(JwtAuthGuard, VendorGuard)
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async getKycDocumentsByUserId(@Req() req: any) {
    // Use userId from authentication token
    return this.kycDocumentsService.listByUserId(req.user.id);
  }

  @Get('user/:userId')
  @ApiOperation({
    summary: 'Get KYC documents for specific user by user ID (Admin & Sub Admins only)',
  })
  @ApiParam({
    name: 'userId',
    required: true,
    description: 'User ID',
    example: '60f6c3f4e1a3b2c4d5e6f789',
  })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Array of KYC documents for the specified user' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async getKycDocumentsByUserIdParam(@Param('userId') userId: string) {
    const documents = await this.kycDocumentsService.listByUserId(userId);

    // Trigger status update if documents exist
    if (documents && documents.length > 0) {
      // Extract kyc_id from the first document (all documents for a user share the same kyc_id)
      const kycId = (documents[0].kyc_id as any)?._id ?? (documents[0].kyc_id as any);
      if (kycId) {
        await this.kycDocumentsService.updateOverallKycStatus(kycId);
      }
    }

    return documents;
  }

  @Get('kyc/:kycId')
  @ApiOperation({ summary: 'Get KYC documents by KYC ID' })
  @ApiParam({
    name: 'kycId',
    required: true,
    description: 'KYC ID',
    example: '60f6c3f4e1a3b2c4d5e6f789',
  })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Array of KYC documents for the specified KYC' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @UseGuards(JwtAuthGuard)
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async getKycDocumentsByKycId(@Param('kycId') kycId: string) {
    return this.kycDocumentsService.listByKycId(kycId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete KYC document by id (Admin & Sub Admins only)' })
  @ApiParam({ name: 'id', required: true, description: 'KYC document id' })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'KYC document deleted' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ResponseMessage(Messages.DELETE_SUCCESS)
  async deleteKycDocument(@Param('id') id: string) {
    return this.kycDocumentsService.delete(id);
  }

  @Patch(':id/approve')
  @ApiOperation({ summary: 'Approve/Reject KYC document (Admin & Sub Admins only)' })
  @ApiParam({ name: 'id', required: true, description: 'KYC document id' })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Updated KYC document' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ResponseMessage(Messages.UPDATE_SUCCESS)
  async approve(@Param('id') id: string, @Body() body: ApproveKycDocumentsDto) {
    return this.kycDocumentsService.approve(
      id,
      body.status as KycDocumentsStatus,
      body.admin_comments
    );
  }

  @Post('update-status/:kycId')
  @ApiOperation({ summary: 'Manually trigger KYC status update (Admin & Sub Admins only)' })
  @ApiParam({ name: 'kycId', required: true, description: 'KYC ID' })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'KYC status updated' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ResponseMessage('KYC status updated successfully')
  async updateKycStatus(@Param('kycId') kycId: string) {
    await this.kycDocumentsService.updateOverallKycStatus(kycId);
    return { success: true, message: 'KYC status updated successfully' };
  }
}
