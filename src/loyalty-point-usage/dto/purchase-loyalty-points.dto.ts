import { IsNotEmpty, IsString, IsMongoId } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class PurchaseLoyaltyPointsDto {
  @ApiProperty({
    description: 'User ID',
    example: '507f1f77bcf86cd799439011',
  })
  @IsNotEmpty()
  @IsString()
  @IsMongoId()
  userId!: string;

  @ApiProperty({
    description: 'Transaction ID',
    example: 'TXN123456789',
  })
  @IsNotEmpty()
  @IsString()
  transactionId!: string;

  @ApiProperty({
    description: 'Loyalty Points Product ID',
    example: '507f1f77bcf86cd799439012',
  })
  @IsNotEmpty()
  @IsString()
  @IsMongoId()
  loyaltyPointsProductId!: string;
}
