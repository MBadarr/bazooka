import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiNotFoundResponse,
  ApiBadRequestResponse,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
} from '@nestjs/swagger';
import { BannerService } from './banner.service';
import { CreateBannerDto } from './dto/create-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';
import { BannerResponseDto } from './dto/banner-response.dto';
import { BannerDocument } from './schemas/banner.schema';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminOrSubAdminGuard } from '../auth/admin-or-sub-admin.guard';
import { ResponseMessage } from '../common/decorators/response-message.decorator';

@ApiTags('Banners')
@Controller('home/banners')
export class BannerController {
  constructor(private readonly bannerService: BannerService) {}

  @Post()
  @ApiOperation({
    summary: 'Create a new banner',
    description: 'Create a new banner. **Accessible to:** Admin and Sub-admin only.',
  })
  @ApiBearerAuth()
  @ApiCreatedResponse({
    description: 'Banner created successfully',
    type: BannerResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Validation error or invalid data' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @ResponseMessage('Banner created successfully')
  async create(@Body() createBannerDto: CreateBannerDto): Promise<BannerDocument> {
    return await this.bannerService.create(createBannerDto);
  }

  @Get()
  @ApiOperation({
    summary: 'Get all banners',
    description:
      'Get all banners (including inactive ones). **Accessible to:** Public (no authentication required).',
  })
  @ApiOkResponse({
    description: 'Banners fetched successfully',
    type: [BannerResponseDto],
  })
  @ResponseMessage('Banners fetched successfully')
  async findAll(): Promise<BannerDocument[]> {
    return await this.bannerService.findAll();
  }

  @Get('promotions')
  @ApiOperation({
    summary: 'Get all promotions',
    description:
      'Get all promotions with only id, title, and arabicTitle. **Accessible to:** Public (no authentication required).',
  })
  @ApiOkResponse({
    description: 'Promotions fetched successfully',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          arabicTitle: { type: 'string' },
        },
      },
    },
  })
  @ResponseMessage('Promotions fetched successfully')
  async getAllPromotions(): Promise<{ id: string; title: string; arabicTitle?: string }[]> {
    return await this.bannerService.getAllPromotions();
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update banner',
    description: 'Update a banner. **Accessible to:** Admin and Sub-admin only.',
  })
  @ApiBearerAuth()
  @ApiOkResponse({
    description: 'Banner updated successfully',
    type: BannerResponseDto,
  })
  @ApiNotFoundResponse({ description: 'Banner not found' })
  @ApiBadRequestResponse({ description: 'Validation error or invalid data' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @ResponseMessage('Banner updated successfully')
  async update(
    @Param('id') id: string,
    @Body() updateBannerDto: UpdateBannerDto
  ): Promise<BannerDocument> {
    return await this.bannerService.update(id, updateBannerDto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete banner',
    description: 'Soft delete a banner. **Accessible to:** Admin and Sub-admin only.',
  })
  @ApiBearerAuth()
  @ApiOkResponse({ description: 'Banner deleted successfully' })
  @ApiNotFoundResponse({ description: 'Banner not found' })
  @ApiBadRequestResponse({ description: 'Invalid banner ID' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  @ResponseMessage('Banner deleted successfully')
  async remove(@Param('id') id: string): Promise<void> {
    return await this.bannerService.remove(id);
  }
}
