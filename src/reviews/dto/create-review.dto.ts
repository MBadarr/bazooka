import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId, IsNotEmpty, IsNumber, IsString, Max, Min } from 'class-validator';

export class CreateReviewDto {
  @ApiProperty({ description: 'User ObjectId' })
  @IsMongoId()
  @IsNotEmpty()
  userId!: string;

  @ApiProperty({ description: 'Product ObjectId' })
  @IsMongoId()
  @IsNotEmpty()
  productId!: string;

  @ApiProperty({ description: 'Order ObjectId' })
  @IsMongoId()
  @IsNotEmpty()
  orderId!: string;

  @ApiProperty({ description: 'Review comments' })
  @IsString()
  @IsNotEmpty()
  comments!: string;

  @ApiProperty({ description: 'Rating from 1 to 5', minimum: 1, maximum: 5 })
  @IsNumber()
  @Min(1)
  @Max(5)
  rating!: number;
}
