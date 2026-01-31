import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class UpdateNotificationsDto {
  @ApiPropertyOptional({
    type: Boolean,
    description: 'Receive offers and promotions notifications',
  })
  @IsOptional()
  @IsBoolean()
  offersAndPromotions?: boolean;

  @ApiPropertyOptional({ type: Boolean, description: 'Receive order status notifications' })
  @IsOptional()
  @IsBoolean()
  ordersStatus?: boolean;

  @ApiPropertyOptional({
    type: String,
    description: 'Device token for push notifications',
    example: 'fcm_token_example_123',
  })
  @IsOptional()
  @IsString()
  deviceToken?: string;
}
