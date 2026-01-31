import { ApiProperty } from '@nestjs/swagger';

export class ActiveVendorProductSummaryDto {
  @ApiProperty({ description: 'Product identifier' })
  id!: string;

  @ApiProperty({ description: 'Vendor identifier' })
  vendorId!: string;

  @ApiProperty({ description: 'Product title (English)' })
  title!: string;

  @ApiProperty({ description: 'Product title (Arabic)' })
  arabicTitle!: string;
}

