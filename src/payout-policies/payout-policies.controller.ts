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
import { PayoutPoliciesService } from './payout-policies.service';
import { CreatePayoutPoliciesDto } from './dto/create-payout-policies.dto';
import { UpdatePayoutPoliciesDto } from './dto/update-payout-policies.dto';
import { Messages } from '../common/constants/messages';
import { ResponseMessage } from '../common/decorators/response-message.decorator';
import {
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';

@ApiTags('Payout Policies')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
@Controller('payout-policies')
export class PayoutPoliciesController {
  constructor(private readonly payoutPoliciesService: PayoutPoliciesService) {}

  @Post()
  @ApiOperation({ summary: 'Create new payout policies' })
  @ApiCreatedResponse({ description: 'Payout policies created' })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ResponseMessage(Messages.CREATE_SUCCESS)
  async create(@Body() dto: CreatePayoutPoliciesDto) {
    try {
      const created = await this.payoutPoliciesService.create(dto);
      return created;
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new BadRequestException(Messages.CREATE_FAILURE);
    }
  }

  @Get()
  @ApiOperation({ summary: 'List all payout policies' })
  @ApiOkResponse({ description: 'Array of payout policies' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async findAll() {
    try {
      const list = await this.payoutPoliciesService.findAll();
      return list;
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new InternalServerErrorException(Messages.FETCH_FAILURE);
    }
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get payout policies by id' })
  @ApiOkResponse({ description: 'Payout policies found' })
  @ApiNotFoundResponse({ description: 'Payout policies not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ResponseMessage(Messages.FETCH_SUCCESS)
  async findOne(@Param('id') id: string) {
    try {
      const doc = await this.payoutPoliciesService.findOne(id);
      return doc;
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new InternalServerErrorException(Messages.FETCH_FAILURE);
    }
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update payout policies by id' })
  @ApiOkResponse({ description: 'Updated payout policies' })
  @ApiNotFoundResponse({ description: 'Payout policies not found' })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ResponseMessage(Messages.UPDATE_SUCCESS)
  async update(@Param('id') id: string, @Body() dto: UpdatePayoutPoliciesDto) {
    try {
      const updated = await this.payoutPoliciesService.update(id, dto);
      return updated;
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new BadRequestException(Messages.UPDATE_FAILURE);
    }
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete payout policies by id' })
  @ApiOkResponse({ description: 'Delete status' })
  @ApiNotFoundResponse({ description: 'Payout policies not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ResponseMessage(Messages.DELETE_SUCCESS)
  async remove(@Param('id') id: string) {
    try {
      const removed = await this.payoutPoliciesService.remove(id);
      return removed;
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw new InternalServerErrorException(Messages.DELETE_FAILURE);
    }
  }
}
