import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AdminKycConfigurationResponseDto {
  @ApiProperty({ description: 'Unique identifier of the KYC configuration' })
  id!: string;

  @ApiProperty({ description: 'ID of the admin user who created this configuration' })
  userId!: string;

  @ApiProperty({ description: 'Title of the KYC configuration' })
  title!: string;

  @ApiProperty({ description: 'Arabic title of the KYC configuration' })
  arabicTitle!: string;

  @ApiProperty({ description: 'Description of the KYC configuration' })
  description!: string;

  @ApiProperty({ description: 'Arabic description of the KYC configuration' })
  arabicDescription!: string;

  @ApiProperty({ description: 'Whether this KYC document is required' })
  isRequired!: boolean;

  @ApiProperty({ description: 'Whether this KYC configuration is active' })
  isActive!: boolean;

  @ApiProperty({ description: 'Array of image URLs for this KYC configuration', type: [String] })
  imageUrl!: string[];

  @ApiProperty({ description: 'Date when the configuration was created' })
  createdAt!: Date;

  @ApiProperty({ description: 'Date when the configuration was last updated' })
  updatedAt!: Date;
}
