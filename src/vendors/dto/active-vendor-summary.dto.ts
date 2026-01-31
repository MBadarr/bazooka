import { ApiProperty } from '@nestjs/swagger';

export class ActiveVendorSummaryDto {
  @ApiProperty({ description: 'Vendor identifier' })
  id!: string;

  @ApiProperty({ description: 'Vendor title (English)' })
  title!: string;

  @ApiProperty({ description: 'Vendor title (Arabic)' })
  arabicTitle!: string;
}

