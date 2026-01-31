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
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
  ApiForbiddenResponse,
  ApiUnauthorizedResponse,
  ApiBadRequestResponse,
  ApiNotFoundResponse,
} from '@nestjs/swagger';
import { PromotionsService } from './promotions.service';
import { CreatePromotionDto } from './dto/create-promotion.dto';
import { UpdatePromotionDto } from './dto/update-promotion.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { VendorOrAdminGuard } from '../auth/vendor-or-admin.guard';
import { ResponseMessage } from '../common/decorators/response-message.decorator';

@ApiTags('Promotions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, VendorOrAdminGuard)
@Controller('promotions')
export class PromotionsController {
  constructor(private readonly promotionsService: PromotionsService) {}

  @Post()
  @ApiOperation({
    summary: 'Create Promotion',
    description:
      'Create a new promotion. **Accessible to:** vendor, admin, sub_admin roles only. Vendors can only create promotions for their own business, while admins/sub-admins can create promotions for any vendor.',
  })
  @ApiResponse({ status: 201, description: 'Promotion created successfully' })
  @ApiBadRequestResponse({ description: 'Invalid promotion data or validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor, admin, or sub_admin role' })
  @ResponseMessage('Promotion created successfully')
  create(@Body() dto: CreatePromotionDto, @Req() req: any) {
    const userId = req.user?.userId || req.user?.id;
    const roles = req.user?.roles;
    return this.promotionsService.create(dto, userId, roles);
  }

  @Get()
  @ApiOperation({
    summary: 'List Promotions',
    description:
      'Get list of promotions with pagination. **Accessible to:** vendor, admin, sub_admin roles only. Vendors see only their own promotions, admins/sub-admins see all promotions.',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number for pagination',
    example: 1,
  })
  @ApiQuery({ name: 'perpage', required: false, description: 'Items per page', example: 10 })
  @ApiResponse({ status: 200, description: 'Promotions fetched successfully' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor, admin, or sub_admin role' })
  @ResponseMessage('Promotions fetched successfully')
  findAll(@Query() query: any, @Req() req: any) {
    const userId = req.user?.userId || req.user?.id;
    const roles = req.user?.roles;
    return this.promotionsService.findAll(query, userId, roles);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get Promotion by ID',
    description:
      'Get a specific promotion by its ID. **Accessible to:** vendor, admin, sub_admin roles only. Vendors can only view their own promotions, admins/sub-admins can view any promotion.',
  })
  @ApiParam({
    name: 'id',
    required: true,
    description: 'Promotion ID',
    example: '60f6c3f4e1a3b2c4d5e6f789',
  })
  @ApiResponse({ status: 200, description: 'Promotion fetched successfully' })
  @ApiNotFoundResponse({ description: 'Promotion not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor, admin, or sub_admin role' })
  @ResponseMessage('Promotion fetched successfully')
  findOne(@Param('id') id: string, @Req() req: any) {
    const userId = req.user?.userId || req.user?.id;
    const roles = req.user?.roles;
    return this.promotionsService.findOne(id, userId, roles);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update Promotion',
    description:
      'Update an existing promotion. **Accessible to:** vendor, admin, sub_admin roles only. Vendors can only update their own promotions, admins/sub-admins can update any promotion.',
  })
  @ApiParam({
    name: 'id',
    required: true,
    description: 'Promotion ID',
    example: '60f6c3f4e1a3b2c4d5e6f789',
  })
  @ApiResponse({ status: 200, description: 'Promotion updated successfully' })
  @ApiBadRequestResponse({ description: 'Invalid update data or validation error' })
  @ApiNotFoundResponse({ description: 'Promotion not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor, admin, or sub_admin role' })
  @ResponseMessage('Promotion updated successfully')
  update(@Param('id') id: string, @Body() dto: UpdatePromotionDto, @Req() req: any) {
    const userId = req.user?.userId || req.user?.id;
    const roles = req.user?.roles;
    return this.promotionsService.update(id, dto, userId, roles);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete Promotion',
    description:
      'Delete a promotion permanently. **Accessible to:** vendor, admin, sub_admin roles only. Vendors can only delete their own promotions, admins/sub-admins can delete any promotion.',
  })
  @ApiParam({
    name: 'id',
    required: true,
    description: 'Promotion ID',
    example: '60f6c3f4e1a3b2c4d5e6f789',
  })
  @ApiResponse({ status: 200, description: 'Promotion deleted successfully' })
  @ApiNotFoundResponse({ description: 'Promotion not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires vendor, admin, or sub_admin role' })
  @ResponseMessage('Promotion deleted successfully')
  remove(@Param('id') id: string, @Req() req: any) {
    const userId = req.user?.userId || req.user?.id;
    const roles = req.user?.roles;
    return this.promotionsService.remove(id, userId, roles);
  }

  // Public-ish endpoint can be separated, but guarded to require auth for per-user usage tracking
  // @Post('apply-coupon')
  // @ResponseMessage('Coupon applied successfully')
  // applyCoupon(@Body() dto: ApplyCouponDto, @Req() req: any) {
  //   const userId = req.user?.userId || req.user?.id;
  //   return this.promotionsService.applyCoupon(dto, userId);
  // }
}
