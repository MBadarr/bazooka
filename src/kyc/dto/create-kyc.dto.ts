import { ApiProperty } from '@nestjs/swagger';
import {
  IsArray,
  IsMongoId,
  IsNotEmpty,
  IsString,
  MaxLength,
  IsOptional,
  ArrayMinSize,
  ArrayMaxSize,
} from 'class-validator';
// import { KycStatus } from '../schemas/kyc.schema';

export class CreateKycDto {
  @ApiProperty({ description: 'KYC title', maxLength: 100, example: 'Commercial Registration' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  title!: string;

  @ApiProperty({ description: 'KYC title in Arabic', maxLength: 100, example: 'السجل التجاري' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  arabicTitle!: string;

  @ApiProperty({ description: 'KYC comments', maxLength: 500, required: false })
  @IsString()
  @MaxLength(500)
  comments?: string;

  @ApiProperty({ required: false })
  @IsString()
  arabicComments?: string;

  @ApiProperty({ type: [String], required: false, example: ['https://example.com/file1.jpg'] })
  @IsArray()
  @IsOptional()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  // @Matches(/^https:\/\/.*\.s3\.amazonaws\.com\//, { each: true, message: 'Each URL must be a valid S3 link' })
  urls?: string[];
}
