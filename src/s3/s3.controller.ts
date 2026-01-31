import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UsePipes,
  ValidationPipe,
  Req,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { S3Service } from './s3.service';
import { UploadUrlDto } from './dto/upload-url.dto';
import { ConfirmUploadDto } from './dto/confirm.dto';
import {
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@ApiTags('Files')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('files')
export class S3Controller {
  constructor(private readonly s3: S3Service) {}

  // Generate presigned upload url / post
  @Post('upload-url')
  @ApiOperation({ summary: 'Generate a presigned URL or POST policy for uploading to S3' })
  @ApiBody({ type: UploadUrlDto })
  @ApiOkResponse({
    description: 'Presigned PUT or POST details',
    schema: {
      oneOf: [
        {
          type: 'object',
          properties: {
            url: { type: 'string', format: 'uri' },
            method: { type: 'string', enum: ['PUT'] },
            key: { type: 'string' },
            bucket: { type: 'string' },
            expiresIn: { type: 'number' },
            requiredHeaders: { type: 'object', additionalProperties: { type: 'string' } },
            publicUrl: { type: 'string', format: 'uri', nullable: true },
          },
        },
        {
          type: 'object',
          properties: {
            presigned: {
              type: 'object',
              properties: {
                url: { type: 'string', format: 'uri' },
                fields: { type: 'object', additionalProperties: { type: 'string' } },
              },
              required: ['url', 'fields'],
            },
            key: { type: 'string' },
            bucket: { type: 'string' },
            expiresIn: { type: 'number' },
            publicUrl: { type: 'string', format: 'uri', nullable: true },
          },
        },
      ],
    },
  })
  @UsePipes(new ValidationPipe({ transform: true }))
  async uploadUrl(@Body() dto: UploadUrlDto, @Req() req: any) {
    const requesterId = req.user?.id;
    if (dto.ownerId && requesterId && dto.ownerId !== requesterId) {
      throw new ForbiddenException('ownerId mismatch');
    }
    const ownerId = requesterId ?? dto.ownerId ?? undefined;
    const key = this.s3.createKey(ownerId, dto.filename, dto.contentType);
    const isPublic = dto.expiresIn == null;
    if ((dto.method ?? 'PUT') === 'POST') {
      return this.s3.generatePresignedPost(key, dto.contentType, dto.expiresIn, isPublic);
    }
    return this.s3.generateUploadUrlPut(key, dto.contentType, dto.expiresIn, isPublic);
  }

  // Confirm upload and record in DB
  @Post('confirm')
  @ApiOperation({ summary: 'Confirm an uploaded object exists and create a DB record' })
  @ApiBody({ type: ConfirmUploadDto })
  @ApiOkResponse({
    description: 'Confirmation result with created file record',
    schema: {
      type: 'object',
      properties: {
        ok: { type: 'boolean', example: true },
        file: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            bucket: { type: 'string' },
            key: { type: 'string' },
            filename: { type: 'string' },
            contentType: { type: 'string' },
            size: { type: 'number' },
            etag: { type: 'string', nullable: true },
            checksum: { type: 'string', nullable: true },
            ownerId: { type: 'string', nullable: true },
            entityType: { type: 'string' },
            targetId: { type: 'string' },
            usage: { type: 'string' },
            storageClass: { type: 'string', nullable: true },
            archivedAt: { type: 'string', format: 'date-time', nullable: true },
            expiresAt: { type: 'string', format: 'date-time', nullable: true },
            deletedAt: { type: 'string', format: 'date-time', nullable: true },
            metadata: { type: 'object', additionalProperties: { type: 'string' } },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
            publicUrl: { type: 'string', format: 'uri', nullable: true },
          },
        },
      },
    },
  })
  @UsePipes(new ValidationPipe({ transform: true }))
  async confirm(@Body() dto: ConfirmUploadDto, @Req() req: any) {
    const requesterId = req.user?.id;
    if (dto.ownerId && requesterId && dto.ownerId !== requesterId) {
      throw new ForbiddenException('ownerId mismatch');
    }
    const ownerId = requesterId ?? dto.ownerId ?? undefined;
    const created = await this.s3.confirmAndCreateRecord({
      key: dto.key,
      filename: dto.filename,
      expectedSize: dto.size,
      expectedChecksum: dto.checksum,
      entityType: dto.entityType,
      targetId: dto.targetId,
      ownerId,
      usage: dto.usage,
    });
    (created as any).publicUrl = this.s3.publicUrlForKey(created.key);
    return { ok: true, file: created };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a file record by ID (optionally include a signed download URL)' })
  @ApiParam({ name: 'id', type: String })
  @ApiQuery({
    name: 'download',
    required: false,
    description: 'Set to true/1 to include a signed download URL',
  })
  @ApiOkResponse({
    description: 'File record',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        bucket: { type: 'string' },
        key: { type: 'string' },
        filename: { type: 'string' },
        contentType: { type: 'string' },
        size: { type: 'number' },
        etag: { type: 'string', nullable: true },
        checksum: { type: 'string', nullable: true },
        ownerId: { type: 'string', nullable: true },
        entityType: { type: 'string' },
        targetId: { type: 'string' },
        usage: { type: 'string' },
        storageClass: { type: 'string', nullable: true },
        archivedAt: { type: 'string', format: 'date-time', nullable: true },
        expiresAt: { type: 'string', format: 'date-time', nullable: true },
        deletedAt: { type: 'string', format: 'date-time', nullable: true },
        metadata: { type: 'object', additionalProperties: { type: 'string' } },
        createdAt: { type: 'string', format: 'date-time' },
        updatedAt: { type: 'string', format: 'date-time' },
        downloadUrl: { type: 'string', format: 'uri', nullable: true },
        publicUrl: { type: 'string', format: 'uri', nullable: true },
      },
    },
  })
  async getById(@Param('id') id: string, @Query('download') download?: string, @Req() req?: any) {
    const includeDownload = download === '1' || download === 'true';
    return this.s3.getFileById(id, includeDownload, req?.user?.id);
  }

  @Delete(':id') // soft-delete
  @ApiOperation({ summary: 'Soft delete a file record (marks deletedAt)' })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({
    description: 'Updated file record',
    schema: {
      type: 'object',
      properties: { id: { type: 'string' }, deletedAt: { type: 'string', format: 'date-time' } },
    },
  })
  async delete(@Param('id') id: string, @Req() req: any) {
    const requesterId = req.user?.id;
    return this.s3.softDeleteById(id, requesterId);
  }

  @Delete(':id/hard')
  @ApiOperation({ summary: 'Hard delete: remove S3 object and delete DB record' })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({
    description: 'Deletion result',
    schema: { type: 'object', properties: { ok: { type: 'boolean', example: true } } },
  })
  async hardDelete(@Param('id') id: string, @Req() req: any) {
    const requesterId = req.user?.id;
    return this.s3.hardDeleteById(id, requesterId);
  }

  @Get()
  @ApiOperation({ summary: 'List files by entity type and target id' })
  @ApiQuery({ name: 'entityType', required: true, description: 'Entity type to filter by' })
  @ApiQuery({ name: 'targetId', required: true, description: 'Target record id to filter by' })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: 'Max items to return',
    schema: { type: 'number', default: 50 },
  })
  @ApiQuery({
    name: 'skip',
    required: false,
    description: 'Items to skip (offset)',
    schema: { type: 'number', default: 0 },
  })
  @ApiOkResponse({
    description: 'List of file records',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          bucket: { type: 'string' },
          key: { type: 'string' },
          filename: { type: 'string' },
          contentType: { type: 'string' },
          size: { type: 'number' },
          etag: { type: 'string', nullable: true },
          checksum: { type: 'string', nullable: true },
          ownerId: { type: 'string', nullable: true },
          entityType: { type: 'string' },
          targetId: { type: 'string' },
          usage: { type: 'string' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
    },
  })
  async list(
    @Query('entityType') entityType: string,
    @Query('targetId') targetId: string,
    @Query('limit') limit = '50',
    @Query('skip') skip = '0'
  ) {
    return this.s3.listByEntity(entityType, targetId, Number(limit), Number(skip));
  }

  // Multipart endpoints
  @Post('multipart/initiate')
  @ApiOperation({ summary: 'Initiate a multipart upload' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        filename: { type: 'string' },
        contentType: { type: 'string' },
        ownerId: { type: 'string', nullable: true },
      },
      required: ['filename', 'contentType'],
    },
  })
  @ApiOkResponse({
    description: 'Multipart upload initiated',
    schema: {
      type: 'object',
      properties: { uploadId: { type: 'string' }, key: { type: 'string' } },
    },
  })
  async initiateMultipart(
    @Body() body: { filename: string; contentType: string; ownerId?: string }
  ) {
    const key = this.s3.createKey(body.ownerId, body.filename, body.contentType);
    return this.s3.createMultipartUpload(key, body.contentType);
  }

  @Post('multipart/part')
  @ApiOperation({ summary: 'Generate a presigned URL for a single multipart part' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        key: { type: 'string' },
        uploadId: { type: 'string' },
        partNumber: { type: 'number' },
      },
      required: ['key', 'uploadId', 'partNumber'],
    },
  })
  @ApiOkResponse({
    description: 'Part upload URL',
    schema: {
      type: 'object',
      properties: {
        url: { type: 'string', format: 'uri' },
        key: { type: 'string' },
        uploadId: { type: 'string' },
        partNumber: { type: 'number' },
      },
    },
  })
  async partUrl(@Body() body: { key: string; uploadId: string; partNumber: number }) {
    return this.s3.generatePartUrl(body.key, body.uploadId, body.partNumber);
  }

  @Post('multipart/complete')
  @ApiOperation({ summary: 'Complete a multipart upload' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        key: { type: 'string' },
        uploadId: { type: 'string' },
        parts: {
          type: 'array',
          items: {
            type: 'object',
            properties: { PartNumber: { type: 'number' }, ETag: { type: 'string' } },
            required: ['PartNumber', 'ETag'],
          },
        },
      },
      required: ['key', 'uploadId', 'parts'],
    },
  })
  @ApiOkResponse({
    description: 'Completion result from S3',
    schema: {
      type: 'object',
      properties: {
        Bucket: { type: 'string', nullable: true },
        Key: { type: 'string', nullable: true },
        ETag: { type: 'string', nullable: true },
        Location: { type: 'string', format: 'uri', nullable: true },
      },
    },
  })
  async completeMultipart(
    @Body()
    body: {
      key: string;
      uploadId: string;
      parts: Array<{ PartNumber: number; ETag: string }>;
    }
  ) {
    const parts = body.parts.map((p) => ({ PartNumber: p.PartNumber, ETag: p.ETag }));
    return this.s3.completeMultipartUpload(body.key, body.uploadId, parts as any);
  }

  @Post('multipart/abort')
  @ApiOperation({ summary: 'Abort a multipart upload' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { key: { type: 'string' }, uploadId: { type: 'string' } },
      required: ['key', 'uploadId'],
    },
  })
  @ApiOkResponse({ description: 'Abort result', schema: { type: 'boolean', example: true } })
  async abortMultipart(@Body() body: { key: string; uploadId: string }) {
    return this.s3.abortMultipartUpload(body.key, body.uploadId);
  }
}
