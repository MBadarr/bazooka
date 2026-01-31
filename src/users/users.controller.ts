import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { PublicUserDto } from './dto/public-user.dto';
import { CreateSubAdminDto } from './dto/create-sub-admin.dto';

// Uncomment when Auth guard is available
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminOrSubAdminGuard } from '../auth/admin-or-sub-admin.guard';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';

@ApiTags('Users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService, private readonly auth: AuthService) {}

  /**
   * Create user (idempotent by phone). This endpoint is suitable for issuing an OTP-BACKED
   * user record or for phone-first registration.
   *
   * Note: actual auth (OTP issuance and verification) will be implemented in the Auth module.
   */
  @Post()
  @ApiOperation({ summary: 'Create or return existing user by phone (idempotent)' })
  @ApiOkResponse({ type: PublicUserDto })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async create(@Body() createUserDto: CreateUserDto) {
    const user = await this.usersService.create(createUserDto);
    await this.auth.issueOtp(createUserDto.phoneE164);
    return user;
  }

  /**
   * Protected endpoint - current user. Requires JWT guard to be enabled.
   * Once your auth module is ready, enable UseGuards(JwtAuthGuard) and
   * ensure req.user contains the authenticated user id.
   */
  @Get('me')
  @ApiOperation({ summary: 'Get current authenticated user' })
  @ApiBearerAuth()
  @ApiOkResponse({
    schema: { oneOf: [{ $ref: getSchemaPath(PublicUserDto) }, { type: 'null' }] },
    description: 'Returns current user or null if not authenticated',
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @UseGuards(JwtAuthGuard)
  async me(@Req() req: any) {
    // NOTE: when guarded, req.user should contain userId (or whole user object)
    const userId = req.user?.sub || req.user?.id;
    if (!userId) return null;
    const userDoc = await this.usersService.findById(userId);
    return this.usersService.toPublic(userDoc);
  }

  /**
   * Public user lookup by id. Returns PublicUserDto.
   */
  @Get(':id')
  @ApiOperation({ summary: 'Get user by id' })
  @ApiParam({ name: 'id', required: true, description: 'User id' })
  @ApiOkResponse({ type: PublicUserDto })
  @ApiNotFoundResponse({ description: 'User not found' })
  async getById(@Param('id') id: string) {
    const userDoc = await this.usersService.findById(id);
    if (!userDoc) throw new NotFoundException('User not found');
    return this.usersService.toPublic(userDoc);
  }

  /**
   * Get user by phone: /users?phone=+1555...
   * Useful for frontend pre-checks (does user exist).
   */
  @Get()
  @ApiOperation({ summary: 'Find user by phone (E.164) via query param' })
  @ApiQuery({ name: 'phone', required: true, example: '+15551234567' })
  @ApiOkResponse({ schema: { oneOf: [{ $ref: getSchemaPath(PublicUserDto) }, { type: 'null' }] } })
  @ApiBadRequestResponse({ description: 'Missing phone query param' })
  async getByPhone(@Query('phone') phone?: string) {
    if (!phone) return { message: 'phone query param required' };
    const userDoc = await this.usersService.findByPhone(phone);
    return userDoc ? this.usersService.toPublic(userDoc) : null;
  }

  /**
   * Admin-only endpoint to get all users. Requires admin or sub_admin role.
   */
  @Get('admin/all')
  @ApiOperation({ summary: 'Get all users (Admin/Sub-Admin only) with pagination' })
  @ApiBearerAuth()
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number for pagination (default: 1)',
  })
  @ApiQuery({
    name: 'perpage',
    required: false,
    description: 'Number of items per page (default: 10)',
  })
  @ApiOkResponse({
    description: 'All users retrieved successfully with pagination',
    schema: {
      type: 'object',
      properties: {
        records: {
          type: 'array',
          items: { $ref: getSchemaPath(PublicUserDto) },
        },
        pagination: {
          type: 'object',
          properties: {
            totalRecords: { type: 'number' },
            page: { type: 'number' },
            limit: { type: 'number' },
            totalPages: { type: 'number' },
          },
        },
      },
    },
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin or sub_admin role' })
  @UseGuards(JwtAuthGuard, AdminOrSubAdminGuard)
  async getAllUsers(@Query('page') page?: string, @Query('perpage') perpage?: string) {
    return this.usersService.findAllPaginated({ page, perpage });
  }

  /**
   * Admin-only endpoint to get all sub-admin users.
   */
  @Get('admin/sub-admins')
  @ApiOperation({ summary: 'Get all sub-admin users (Admin only) with pagination' })
  @ApiBearerAuth()
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number for pagination (default: 1)',
  })
  @ApiQuery({
    name: 'perpage',
    required: false,
    description: 'Number of items per page (default: 10)',
  })
  @ApiOkResponse({
    description: 'All sub-admin users retrieved successfully with pagination',
    schema: {
      type: 'object',
      properties: {
        records: {
          type: 'array',
          items: { $ref: getSchemaPath(PublicUserDto) },
        },
        pagination: {
          type: 'object',
          properties: {
            totalRecords: { type: 'number' },
            page: { type: 'number' },
            limit: { type: 'number' },
            totalPages: { type: 'number' },
          },
        },
      },
    },
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin role' })
  @UseGuards(JwtAuthGuard, AdminGuard)
  async getAllSubAdmins(@Query('page') page?: string, @Query('perpage') perpage?: string) {
    return this.usersService.findAllSubAdminsPaginated({ page, perpage });
  }

  /**
   * Admin-only endpoint to create new sub-admin user.
   */
  @Post('admin/sub-admin')
  @ApiOperation({ summary: 'Create new sub-admin user (Admin only)' })
  @ApiBearerAuth()
  @ApiOkResponse({ type: PublicUserDto })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin role' })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @UseGuards(JwtAuthGuard, AdminGuard)
  async createSubAdmin(@Body() createSubAdminDto: CreateSubAdminDto) {
    // Hash the password
    const bcrypt = require('bcryptjs');
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(createSubAdminDto.password, saltRounds);

    return this.usersService.createSubAdmin(createSubAdminDto, passwordHash);
  }

  /**
   * Admin-only endpoint to delete user by id.
   */
  @Delete('admin/:id')
  @ApiOperation({ summary: 'Delete user by id (Admin only)' })
  @ApiBearerAuth()
  @ApiParam({ name: 'id', required: true, description: 'User id' })
  @ApiOkResponse({ description: 'User deleted successfully' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: requires admin role' })
  @ApiNotFoundResponse({ description: 'User not found' })
  @UseGuards(JwtAuthGuard, AdminGuard)
  async deleteUser(@Param('id') id: string) {
    return this.usersService.deleteUser(id);
  }

  /**
   * Update user (only owner or admin should be allowed). Guard this endpoint with
   * JwtAuthGuard + a Roles guard in the future.
   */
  @Patch(':id')
  @ApiOperation({ summary: 'Update user by id' })
  @ApiParam({ name: 'id', required: true, description: 'User id' })
  @ApiBearerAuth()
  @ApiOkResponse({ type: PublicUserDto })
  @ApiBadRequestResponse({ description: 'Validation error' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid JWT token' })
  @ApiForbiddenResponse({ description: 'Forbidden: insufficient permissions' })
  @ApiNotFoundResponse({ description: 'User not found' })
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  @UseGuards(JwtAuthGuard)
  async update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return await this.usersService.update(id, dto);
  }
}
