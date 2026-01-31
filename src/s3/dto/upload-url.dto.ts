import { IsString, IsOptional, IsIn, IsNumber, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FileEntityType, FileUsage } from '../schemas/file.schema';

export class UploadUrlDto {
  @ApiProperty({ description: 'Original filename including extension', example: 'photo.jpg' })
  @IsString()
  filename!: string;

  @ApiProperty({ description: 'MIME type of the file', example: 'image/jpeg' })
  @IsString()
  contentType!: string;

  @ApiPropertyOptional({
    description: 'Upload method to use',
    enum: ['PUT', 'POST'],
    default: 'PUT',
  })
  @IsOptional()
  @IsIn(['PUT', 'POST'])
  method?: 'PUT' | 'POST';

  @ApiPropertyOptional({
    description: 'Signed URL expiration in seconds',
    minimum: 1,
    example: 600,
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  expiresIn?: number;

  // target metadata to associate later (optional at upload time)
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
    description: 'Usage/context of the file',
    enum: Object.values(FileUsage),
    example: FileUsage.AVATAR,
  })
  @IsOptional()
  @IsIn(Object.values(FileUsage))
  usage?: FileUsage | string;
}
