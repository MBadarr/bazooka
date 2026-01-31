import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId } from 'class-validator';

export class SetDefaultPaymentMethodDto {
  @ApiProperty({ description: 'Payment method ID to set as default' })
  @IsMongoId()
  payment_method_id!: string;
}
