import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateVendorFeaturedDto {
  @ApiProperty({
    description: 'Whether the vendor is featured',
    example: true,
  })
  @IsBoolean()
  @Type(() => Boolean)
  isFeatured!: boolean;
}

