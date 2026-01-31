import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class BannerResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiPropertyOptional()
  arabicTitle?: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiPropertyOptional()
  arabicDescription?: string;

  @ApiProperty()
  imageUrl!: string;

  @ApiProperty()
  vendorId!: string;

  @ApiProperty()
  newArrivals!: boolean;

  @ApiPropertyOptional()
  promotionId?: string;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  bannerStartDate!: Date;

  @ApiProperty()
  bannerEndDate!: Date;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
