import { ApiProperty } from '@nestjs/swagger';
import {
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  ArrayMinSize,
  ArrayMaxSize,
} from 'class-validator';

export class UpdateKycDto {
  @ApiProperty({ maxLength: 100, required: false })
  @IsString()
  @MaxLength(100)
  title?: string;

  @ApiProperty({ maxLength: 100, required: false })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  arabicTitle?: string;

  @ApiProperty({ type: [String], required: false })
  @IsArray()
  @IsOptional()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  urls?: string[];

  @ApiProperty({ required: false })
  @IsString()
  comments?: string;

  @ApiProperty({ required: false })
  @IsString()
  arabicComments?: string;
}
