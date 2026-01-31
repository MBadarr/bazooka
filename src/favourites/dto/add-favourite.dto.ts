import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId } from 'class-validator';

export class AddFavouriteDto {
  @ApiProperty()
  @IsMongoId()
  productId!: string;
}
