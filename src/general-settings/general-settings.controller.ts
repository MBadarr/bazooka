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
import { GeneralSettingsService } from './general-settings.service';
import { CreateGeneralSettingsDto } from './dto/create-general-settings.dto';
import { UpdateGeneralSettingsDto } from './dto/update-general-settings.dto';
import { Messages } from '../common/constants/messages';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import {
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';

@ApiTags('General Settings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
@Controller('general-settings')
export class GeneralSettingsController {
  constructor(private readonly generalSettingsService: GeneralSettingsService) {}

  @Post()
  @ApiOperation({ summary: 'Create new general settings' })
  @ApiCreatedResponse({ description: 'General settings created' })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ResponseMessage(Messages.CREATE_SUCCESS)
  async create(@Body() dto: CreateGeneralSettingsDto) {
    try {
      const created = await this.generalSettingsService.create(dto);
      return created;
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new BadRequestException(Messages.CREATE_FAILURE);
    }
  }

  @Get()
  @ApiOperation({ summary: 'List all general settings' })
  @ApiOkResponse({ description: 'Array of general settings' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async findAll() {
    try {
      const list = await this.generalSettingsService.findAll();
      return list;
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new InternalServerErrorException(Messages.FETCH_FAILURE);
    }
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get general settings by id' })
  @ApiOkResponse({ description: 'General settings found' })
  @ApiNotFoundResponse({ description: 'General settings not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async findOne(@Param('id') id: string) {
    try {
      const doc = await this.generalSettingsService.findOne(id);
      return doc;
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new InternalServerErrorException(Messages.FETCH_FAILURE);
    }
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update general settings by id' })
  @ApiOkResponse({ description: 'Updated general settings' })
  @ApiNotFoundResponse({ description: 'General settings not found' })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ResponseMessage(Messages.UPDATE_SUCCESS)
  async update(@Param('id') id: string, @Body() dto: UpdateGeneralSettingsDto) {
    try {
      const updated = await this.generalSettingsService.update(id, dto);
      return updated;
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new BadRequestException(Messages.UPDATE_FAILURE);
    }
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete general settings by id' })
  @ApiOkResponse({ description: 'Delete status' })
  @ApiNotFoundResponse({ description: 'General settings not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ResponseMessage(Messages.DELETE_SUCCESS)
  async remove(@Param('id') id: string) {
    try {
      const removed = await this.generalSettingsService.remove(id);
      return removed;
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new InternalServerErrorException(Messages.DELETE_FAILURE);
    }
  }
}
