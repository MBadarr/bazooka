import { IsString, IsNumber, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FileEntityType, FileUsage } from '../schemas/file.schema';

export class ConfirmUploadDto {
  @ApiProperty({
    description: 'S3 object key that was uploaded',
    example: 'uploads/64f0c8f2/user123/2a3b4c5d6e.jpg',
  })
  @IsString()
  key!: string;

  @ApiProperty({ description: 'Original filename sent by the client', example: 'avatar.jpg' })
  @IsString()
  filename!: string;

  @ApiProperty({
    description: 'File size in bytes (should match the uploaded object)',
    example: 245123,
  })
  @IsNumber()
  size!: number;

  @ApiPropertyOptional({
    description: 'Optional checksum to validate integrity (e.g., MD5/sha256)',
    example: 'e3b0c44298fc1c149afbf4c8996fb924',
  })
  @IsOptional()
  @IsString()
  checksum?: string;

  // required to link record
  @ApiProperty({
    description: 'Entity type this file belongs to',
    enum: Object.values(FileEntityType),
    example: FileEntityType.USER,
  })
  @IsString()
  entityType!: FileEntityType | string;

  @ApiProperty({ description: 'Target entity record ID', example: '64f0c8f2b3f1a2c9d0e12345' })
  @IsString()
  targetId!: string;

  @ApiPropertyOptional({
    description: 'Uploader user ID (ObjectId)',
    example: '64f0c8f2b3f1a2c9d0e12345',
  })
  @IsOptional()
  @IsString()
  ownerId?: string;

  @ApiPropertyOptional({
    description: 'Usage/context for this file',
    enum: Object.values(FileUsage),
    example: FileUsage.AVATAR,
  })
  @IsOptional()
  @IsString()
  usage?: FileUsage | string;
}
