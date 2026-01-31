import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsEnum,
  MaxLength,
  IsMongoId,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { KycDocumentsStatus } from '../schemas/kyc-documents.schema';

export class CreateKycDocumentsDto {
  @ApiProperty({
    description: 'Admin KYC configuration ID (references admin_kyc_configurations table)',
    example: '60f6c3f4e1a3b2c4d5e6f789',
  })
  @IsNotEmpty()
  @IsMongoId()
  admin_kyc_id!: string;

  @ApiProperty({
    description: 'Array of document URLs',
    example: ['https://example.com/doc1.pdf', 'https://example.com/doc2.jpg'],
  })
  @IsArray()
  @IsString({ each: true })
  documents_urls!: string[];

  @ApiPropertyOptional({ description: 'Vendor comments', example: 'Please review these documents' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  vendor_comments?: string;

  @ApiPropertyOptional({
    description: 'Document status',
    enum: KycDocumentsStatus,
    example: KycDocumentsStatus.UNDER_REVIEW,
  })
  @IsOptional()
  @IsEnum(KycDocumentsStatus)
  status?: KycDocumentsStatus;

  @ApiPropertyOptional({ description: 'Admin comments', example: 'Documents look good' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  admin_comments?: string;
}

export class UpdateKycDocumentsDto {
  @ApiPropertyOptional({
    description: 'Array of document URLs',
    example: ['https://example.com/doc1.pdf', 'https://example.com/doc2.jpg'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  documents_urls?: string[];

  @ApiPropertyOptional({ description: 'Vendor comments', example: 'Updated documents' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  vendor_comments?: string;

  @ApiPropertyOptional({
    description: 'Document status',
    enum: KycDocumentsStatus,
    example: KycDocumentsStatus.UNDER_REVIEW,
  })
  @IsOptional()
  @IsEnum(KycDocumentsStatus)
  status?: KycDocumentsStatus;

  @ApiPropertyOptional({ description: 'Admin comments', example: 'Documents look good' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  admin_comments?: string;
}

export class ApproveKycDocumentsDto {
  @ApiProperty({
    description: 'Status to set',
    enum: KycDocumentsStatus,
    example: KycDocumentsStatus.APPROVED,
  })
  @IsNotEmpty()
  @IsEnum(KycDocumentsStatus)
  status!: KycDocumentsStatus;

  @ApiPropertyOptional({ description: 'Admin comments', example: 'Documents approved' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  admin_comments?: string;
}

export class SubmitKycDocumentsDto {
  @ApiProperty({ description: 'Array of KYC document submissions', type: [CreateKycDocumentsDto] })
  @IsArray()
  @IsNotEmpty({ each: true })
  documents!: CreateKycDocumentsDto[];
}
