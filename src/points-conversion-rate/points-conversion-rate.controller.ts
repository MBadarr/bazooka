import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UsePipes,
  ValidationPipe,
  UseGuards,
} from '@nestjs/common';
import { PointsConversionRateService } from './points-conversion-rate.service';
import { CreatePointsConversionRateDto } from './dto/create-points-conversion-rate.dto';
import { UpdatePointsConversionRateDto } from './dto/update-points-conversion-rate.dto';
import { AdminOrSubAdminGuard } from '../auth/admin-or-sub-admin.guard';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiNotFoundResponse,
  ApiParam,
  ApiQuery,
  ApiBody,
  ApiForbiddenResponse,
  ApiUnauthorizedResponse,
  ApiBadRequestResponse,
} from '@nestjs/swagger';
@ApiTags('Points Conversion Rate')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
@Controller('points-conversion-rate')
export class PointsConversionRateController {
  constructor(private readonly service: PointsConversionRateService) {}

  @Post()
  @UsePipes(new ValidationPipe({ whitelist: true }))
  @ApiOperation({ summary: 'Create a new points conversion rate' })
  @ApiCreatedResponse({ description: 'Points conversion rate created successfully' })
  @ApiBadRequestResponse({ description: 'Invalid input data' })
  @ApiUnauthorizedResponse({ description: 'Unauthorized access' })
  @ApiForbiddenResponse({ description: 'Forbidden resource' })
  create(@Body() dto: CreatePointsConversionRateDto) {
    return this.service.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all points conversion rates' })
  @ApiOkResponse({ description: 'Points conversion rates fetched successfully' })
  @ApiUnauthorizedResponse({ description: 'Unauthorized access' })
  @ApiForbiddenResponse({ description: 'Forbidden resource' })
  findAll() {
    return this.service.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a points conversion rate by ID' })
  @ApiOkResponse({ description: 'Points conversion rate fetched successfully' })
  @ApiNotFoundResponse({ description: 'Points conversion rate not found' })
  @ApiUnauthorizedResponse({ description: 'Unauthorized access' })
  @ApiForbiddenResponse({ description: 'Forbidden resource' })
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id')
  @UsePipes(new ValidationPipe({ whitelist: true }))
  @ApiOperation({ summary: 'Update a points conversion rate by ID' })
  @ApiOkResponse({ description: 'Points conversion rate updated successfully' })
  @ApiNotFoundResponse({ description: 'Points conversion rate not found' })
  @ApiUnauthorizedResponse({ description: 'Unauthorized access' })
  @ApiForbiddenResponse({ description: 'Forbidden resource' })
  update(@Param('id') id: string, @Body() dto: UpdatePointsConversionRateDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a points conversion rate by ID' })
  @ApiOkResponse({ description: 'Points conversion rate deleted successfully' })
  @ApiNotFoundResponse({ description: 'Points conversion rate not found' })
  @ApiUnauthorizedResponse({ description: 'Unauthorized access' })
  @ApiForbiddenResponse({ description: 'Forbidden resource' })
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
