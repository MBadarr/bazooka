import { ApiProperty } from '@nestjs/swagger';

export class ProductResponseDto {
  @ApiProperty({
    type: Boolean,
    example: false,
    description:
      'Indicates whether the product is favorited by the authenticated user. Always false for unauthenticated users.',
  })
  favourited!: boolean;
}
