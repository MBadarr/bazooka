import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsString } from 'class-validator';

export class CreateCmsManagementDto {
  @ApiProperty({ description: 'Title in English' })
  @IsString()
  title!: string;

  @ApiProperty({ description: 'Title in Arabic' })
  @IsString()
  arabic_title!: string;

  @ApiProperty({ description: 'Description in English' })
  @IsString()
  description!: string;

  @ApiProperty({ description: 'Description in Arabic' })
  @IsString()
  arabic_description!: string;

  @ApiProperty({ description: 'Version number' })
  @IsNumber()
  version!: number;
}
