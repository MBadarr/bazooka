import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CmsManagementService } from './cms-management.service';
import { CreateCmsManagementDto } from './dto/create-cms-management.dto';
import { UpdateCmsManagementDto } from './dto/update-cms-management.dto';
import { Messages } from '../common/constants/messages';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import {
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';

@ApiTags('CMS Management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
@Controller('cms-management')
export class CmsManagementController {
  constructor(private readonly cmsManagementService: CmsManagementService) {}

  @Post()
  @ApiOperation({ summary: 'Create new CMS content' })
  @ApiCreatedResponse({ description: 'CMS content created' })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ResponseMessage(Messages.CREATE_SUCCESS)
  async create(@Body() dto: CreateCmsManagementDto) {
    try {
      const created = await this.cmsManagementService.create(dto);
      return created;
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new BadRequestException(Messages.CREATE_FAILURE);
    }
  }

  @Get()
  @ApiOperation({ summary: 'List all CMS content' })
  @ApiOkResponse({ description: 'Array of CMS content' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async findAll() {
    try {
      const list = await this.cmsManagementService.findAll();
      return list;
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new InternalServerErrorException(Messages.FETCH_FAILURE);
    }
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get CMS content by id' })
  @ApiOkResponse({ description: 'CMS content found' })
  @ApiNotFoundResponse({ description: 'CMS content not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async findOne(@Param('id') id: string) {
    try {
      const doc = await this.cmsManagementService.findOne(id);
      return doc;
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new InternalServerErrorException(Messages.FETCH_FAILURE);
    }
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update CMS content by id' })
  @ApiOkResponse({ description: 'Updated CMS content' })
  @ApiNotFoundResponse({ description: 'CMS content not found' })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ResponseMessage(Messages.UPDATE_SUCCESS)
  async update(@Param('id') id: string, @Body() dto: UpdateCmsManagementDto) {
    try {
      const updated = await this.cmsManagementService.update(id, dto);
      return updated;
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new BadRequestException(Messages.UPDATE_FAILURE);
    }
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete CMS content by id' })
  @ApiOkResponse({ description: 'Delete status' })
  @ApiNotFoundResponse({ description: 'CMS content not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ResponseMessage(Messages.DELETE_SUCCESS)
  async remove(@Param('id') id: string) {
    try {
      const removed = await this.cmsManagementService.remove(id);
      return removed;
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new InternalServerErrorException(Messages.DELETE_FAILURE);
    }
  }
}
