import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AbortMultipartUploadCommand,
  CompletedPart,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { v4 as uuidv4 } from 'uuid';
import { S3_CLIENT } from './s3.provider';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { File, FileDocument } from './schemas/file.schema';

@Injectable()
export class S3Service {
  private readonly bucket: string;
  private readonly uploadPrefix: string;
  private readonly defaultExpiry: number;
  private readonly region: string;
  private readonly endpoint: string | undefined;
  private readonly forcePathStyle: boolean;
  private readonly publicBaseUrl: string | undefined;
  private readonly publicAclMode: 'acl' | 'none';
  private readonly logger = new Logger(S3Service.name);

  constructor(
    @Inject(S3_CLIENT) private readonly s3: S3Client,
    @InjectModel(File.name) private readonly fileModel: Model<FileDocument>
  ) {
    this.bucket =
      process.env.S3_BUCKET ??
      (() => {
        throw new Error('S3_BUCKET missing');
      })();
    this.uploadPrefix = process.env.S3_UPLOAD_PREFIX ?? 'uploads/';
    this.defaultExpiry = Number(process.env.S3_SIGNED_URL_EXPIRATION ?? '600');
    this.region = process.env.AWS_REGION ?? 'us-east-1';
    this.endpoint = process.env.S3_ENDPOINT;
    this.forcePathStyle =
      (process.env.S3_FORCE_PATH_STYLE ?? '').toLowerCase() === 'true' ||
      process.env.S3_FORCE_PATH_STYLE === '1';
    this.publicBaseUrl = process.env.S3_PUBLIC_BASE_URL; // optional override
    this.publicAclMode =
      (process.env.S3_PUBLIC_ACL_MODE ?? 'none').toLowerCase() === 'acl' ? 'acl' : 'none';
  }

  // create safe key matching your unique key constraint
  createKey(ownerId: string | undefined, filename: string, contentType?: string) {
    const safe = (filename || 'file').replace(/[^a-zA-Z0-9.\-_]/g, '_').slice(0, 128);
    const ext = this.resolveExtension(safe, contentType);
    const ownerSegment = ownerId ? `${ownerId}/` : '';
    // ensure key uniqueness via uuid
    return `${this.uploadPrefix}${ownerSegment}${uuidv4()}${ext}`;
  }

  private buildPublicUrl(key: string): string {
    // explicit override
    if (this.publicBaseUrl) {
      return `${this.publicBaseUrl.replace(/\/+$/, '')}/${key}`;
    }
    // If a custom endpoint is set
    if (this.endpoint) {
      try {
        const u = new URL(this.endpoint);
        const basePath = u.pathname?.replace(/\/+$/, '') || '';
        if (this.forcePathStyle) {
          return `${u.protocol}//${u.host}${basePath}/${this.bucket}/${key}`;
        }
        // virtual-host style
        return `${u.protocol}//${this.bucket}.${u.host}${basePath}/${key}`;
      } catch (_e) {
        // fallback to raw endpoint string if not a valid URL
        const ep = this.endpoint.replace(/\/+$/, '');
        if (this.forcePathStyle) return `${ep}/${this.bucket}/${key}`;
        return `${ep.replace(/^https?:\/\//, 'https://${this.bucket}.')}/${key}`;
      }
    }
    // default AWS S3 style
    return `https://${this.bucket}.s3.${this.region}.amazonaws.com/${key}`;
  }

  public publicUrlForKey(key: string): string {
    return this.buildPublicUrl(key);
  }

  private resolveExtension(filename: string, contentType?: string): string {
    const map: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/jpg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
      'image/gif': '.gif',
      'image/heic': '.heic',
      'application/pdf': '.pdf',
      'video/mp4': '.mp4',
      'audio/mpeg': '.mp3',
      'audio/mp3': '.mp3',
      'text/plain': '.txt',
    };

    const mime = (contentType || '').toLowerCase();
    const mimeExt = map[mime];

    const match = (filename || '').match(/\.([a-z0-9]{2,10})$/i);
    let nameExt = match ? `.${match[1].toLowerCase()}` : '';

    // normalize common cases
    if (nameExt === '.jpeg') nameExt = '.jpg';
    if (nameExt === '.jp') nameExt = '.jpg';

    if (mimeExt) return mimeExt;
    if (/^\.[a-z0-9]{2,6}$/.test(nameExt)) return nameExt;
    return '';
  }

  // Presigned PUT
  async generateUploadUrlPut(
    key: string,
    contentType: string,
    expiresInSec?: number,
    publicRead?: boolean
  ) {
    try {
      const useAcl = publicRead && this.publicAclMode === 'acl';
      const cmd = new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
        ACL: useAcl ? 'public-read' : undefined,
      });
      const url = await getSignedUrl(this.s3, cmd, {
        expiresIn: expiresInSec ?? this.defaultExpiry,
      });
      const requiredHeaders: Record<string, string> = { 'Content-Type': contentType };
      if (useAcl) requiredHeaders['x-amz-acl'] = 'public-read';
      return {
        url,
        method: 'PUT',
        key,
        bucket: this.bucket,
        expiresIn: expiresInSec ?? this.defaultExpiry,
        requiredHeaders,
        publicUrl: publicRead ? this.buildPublicUrl(key) : undefined,
      } as any;
    } catch (err: any) {
      this.logger.error(
        `generateUploadUrlPut failed: ${err?.name ?? ''} (${
          err?.$metadata?.httpStatusCode ?? ''
        }) reqId=${err?.$metadata?.requestId ?? ''}`,
        err
      );
      throw new InternalServerErrorException('Failed to generate upload URL');
    }
  }

  // Presigned POST
  async generatePresignedPost(
    key: string,
    contentType: string,
    expiresInSec?: number,
    publicRead?: boolean
  ) {
    try {
      const useAcl = publicRead && this.publicAclMode === 'acl';
      const params = {
        Bucket: this.bucket,
        Key: key,
        Conditions: [
          ['content-length-range', 0, Number(process.env.S3_MAX_UPLOAD_BYTES ?? 50 * 1024 * 1024)],
          ['eq', '$Content-Type', contentType],
        ],
        Fields: {
          'Content-Type': contentType,
        },
        Expires: expiresInSec ?? this.defaultExpiry,
      } as any;
      if (useAcl) {
        params.Fields.acl = 'public-read';
        params.Conditions.push(['eq', '$acl', 'public-read']);
      }
      const presigned = await createPresignedPost(this.s3, params);
      return {
        presigned,
        key,
        bucket: this.bucket,
        expiresIn: params.Expires,
        publicUrl: publicRead ? this.buildPublicUrl(key) : undefined,
      } as any;
    } catch (err: any) {
      this.logger.error(
        `generatePresignedPost failed: ${err?.name ?? ''} (${
          err?.$metadata?.httpStatusCode ?? ''
        }) reqId=${err?.$metadata?.requestId ?? ''}`,
        err
      );
      throw new InternalServerErrorException('Failed to generate presigned post');
    }
  }

  // Download URL by S3 key
  async generateDownloadUrl(key: string, expiresInSec?: number) {
    try {
      const cmd = new GetObjectCommand({ Bucket: this.bucket, Key: key });
      const url = await getSignedUrl(this.s3, cmd, {
        expiresIn: expiresInSec ?? this.defaultExpiry,
      });
      return {
        url,
        method: 'GET',
        key,
        bucket: this.bucket,
        expiresIn: expiresInSec ?? this.defaultExpiry,
      };
    } catch (err: any) {
      this.logger.error(
        `generateDownloadUrl failed: ${err?.name ?? ''} (${
          err?.$metadata?.httpStatusCode ?? ''
        }) reqId=${err?.$metadata?.requestId ?? ''}`,
        err
      );
      throw new InternalServerErrorException('Failed to generate download URL');
    }
  }

  // Head object for verifying upload
  async headObject(key: string) {
    try {
      const cmd = new HeadObjectCommand({ Bucket: this.bucket, Key: key });
      return await this.s3.send(cmd);
    } catch (err: any) {
      if (err?.$metadata?.httpStatusCode === 404) {
        throw new NotFoundException('Object not found');
      }
      this.logger.error(
        `headObject failed: ${err?.name ?? ''} (${err?.$metadata?.httpStatusCode ?? ''}) reqId=${
          err?.$metadata?.requestId ?? ''
        }`,
        err
      );
      throw new InternalServerErrorException('Failed to head object');
    }
  }

  // Confirm upload and create DB record
  async confirmAndCreateRecord(opts: {
    key: string;
    filename: string;
    expectedSize: number;
    expectedChecksum?: string | undefined;
    entityType: string;
    targetId: string;
    usage?: string;
    ownerId?: string;
    storageClass?: string | null;
    expiresAt?: Date | null;
  }) {
    const {
      key,
      filename,
      expectedChecksum,
      entityType,
      targetId,
      usage,
      ownerId,
      storageClass,
      expiresAt,
    } = opts;

    // Validate key prefix and ownership
    if (!key.startsWith(this.uploadPrefix)) {
      throw new BadRequestException('Invalid object key');
    }
    if (ownerId) {
      const expectedPrefix = `${this.uploadPrefix}${ownerId}/`;
      if (!key.startsWith(expectedPrefix)) {
        throw new ForbiddenException('Key does not belong to the owner');
      }
    }

    // Verify object exists and matches size
    const head = await this.headObject(key);
    const contentLength = Number(head.ContentLength ?? 0);
    const etag = head.ETag?.replace(/"/g, '') ?? null;
    console.log('------------------------------ ', contentLength);

    // if (contentLength !== expectedSize) {
    //   // allow a small tolerance? For strict: throw
    //   throw new BadRequestException('Uploaded file size does not match expected size');
    // }

    if (expectedChecksum) {
      // prefer explicit metadata field 'checksum' (x-amz-meta-checksum)
      const metaChecksum = head.Metadata
        ? head.Metadata['checksum'] || head.Metadata['x-amz-meta-checksum']
        : undefined;
      if (metaChecksum && metaChecksum !== expectedChecksum) {
        throw new BadRequestException('Checksum mismatch');
      }
      // If metaChecksum missing, you may still accept but it's less secure
    }

    // Compose DB doc
    let ownerObjectId: Types.ObjectId | null = null;
    if (ownerId) {
      if (!Types.ObjectId.isValid(ownerId)) {
        throw new BadRequestException('Invalid ownerId');
      }
      ownerObjectId = new Types.ObjectId(ownerId);
    }
    const doc = {
      bucket: this.bucket,
      key,
      filename,
      contentType: head.ContentType ?? 'application/octet-stream',
      size: contentLength,
      etag,
      checksum: expectedChecksum ?? null,
      ownerId: ownerObjectId,
      entityType,
      targetId,
      usage: usage ?? 'other',
      storageClass: storageClass ?? head.StorageClass ?? null,
      archivedAt: null,
      expiresAt: expiresAt ?? null,
      deletedAt: null,
      metadata: head.Metadata ?? {},
    };

    const file = await this.fileModel.create(doc);
    return file.toJSON();
  }

  // Soft delete (mark deletedAt)
  async softDeleteById(id: string, requesterId?: string) {
    const file = await this.fileModel.findById(id);
    if (!file) throw new NotFoundException('File not found');
    if (!requesterId || file.ownerId?.toString() !== requesterId) {
      throw new ForbiddenException('Only the file owner can delete this file');
    }
    file.deletedAt = new Date();
    await file.save();
    return file.toJSON();
  }

  // Hard delete: remove DB record and remove S3 object
  async hardDeleteById(id: string, requesterId?: string) {
    const file = await this.fileModel.findById(id);
    if (!file) throw new NotFoundException('File not found');
    if (!requesterId || file.ownerId?.toString() !== requesterId) {
      throw new ForbiddenException('Only the file owner can delete this file');
    }
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: file.key }));
    await file.deleteOne();
    return { ok: true };
  }

  // Get file metadata by id and optionally return download url
  async getFileById(id: string, includeDownloadUrl = false, requesterId?: string) {
    const file = await this.fileModel.findById(id);
    if (!file) throw new NotFoundException('File not found');
    const out = file.toJSON();
    (out as any).publicUrl = this.buildPublicUrl(file.key);
    if (includeDownloadUrl) {
      if (file.ownerId && requesterId && file.ownerId.toString() !== requesterId) {
        throw new ForbiddenException('Only the file owner can get a download URL');
      }
      const dl = await this.generateDownloadUrl(file.key);
      (out as any).downloadUrl = dl.url;
    }
    return out;
  }

  // list by entity/target with pagination
  async listByEntity(entityType: string, targetId: string, limit = 50, skip = 0) {
    const query = { entityType, targetId, deletedAt: null };
    return this.fileModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean();
  }

  // Multipart helpers (initiate / part url / complete / abort)
  async createMultipartUpload(key: string, contentType: string) {
    try {
      const cmd = new CreateMultipartUploadCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
      });
      const out = await this.s3.send(cmd);
      return { uploadId: out.UploadId, key };
    } catch (err: any) {
      this.logger.error(
        `createMultipartUpload failed: ${err?.name ?? ''} (${
          err?.$metadata?.httpStatusCode ?? ''
        }) reqId=${err?.$metadata?.requestId ?? ''}`,
        err
      );
      throw new InternalServerErrorException('Failed to initiate multipart upload');
    }
  }

  async generatePartUrl(key: string, uploadId: string, partNumber: number, expiresInSec?: number) {
    try {
      const cmd = new UploadPartCommand({
        Bucket: this.bucket,
        Key: key,
        UploadId: uploadId,
        PartNumber: partNumber,
      });
      const url = await getSignedUrl(this.s3, cmd, {
        expiresIn: expiresInSec ?? this.defaultExpiry,
      });
      return { url, key, uploadId, partNumber };
    } catch (err: any) {
      this.logger.error(
        `generatePartUrl failed: ${err?.name ?? ''} (${
          err?.$metadata?.httpStatusCode ?? ''
        }) reqId=${err?.$metadata?.requestId ?? ''}`,
        err
      );
      throw new InternalServerErrorException('Failed to generate part url');
    }
  }

  async completeMultipartUpload(key: string, uploadId: string, parts: CompletedPart[]) {
    try {
      const cmd = new CompleteMultipartUploadCommand({
        Bucket: this.bucket,
        Key: key,
        UploadId: uploadId,
        MultipartUpload: { Parts: parts },
      });
      return await this.s3.send(cmd);
    } catch (err: any) {
      this.logger.error(
        `completeMultipartUpload failed: ${err?.name ?? ''} (${
          err?.$metadata?.httpStatusCode ?? ''
        }) reqId=${err?.$metadata?.requestId ?? ''}`,
        err
      );
      throw new InternalServerErrorException('Failed to complete multipart upload');
    }
  }

  async abortMultipartUpload(key: string, uploadId: string) {
    try {
      await this.s3.send(
        new AbortMultipartUploadCommand({ Bucket: this.bucket, Key: key, UploadId: uploadId })
      );
      return true;
    } catch (err: any) {
      this.logger.error(
        `abortMultipartUpload failed: ${err?.name ?? ''} (${
          err?.$metadata?.httpStatusCode ?? ''
        }) reqId=${err?.$metadata?.requestId ?? ''}`,
        err
      );
      throw new InternalServerErrorException('Failed to abort multipart upload');
    }
  }
}
