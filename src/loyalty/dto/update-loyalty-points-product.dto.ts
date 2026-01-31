import { PartialType } from '@nestjs/swagger';
import { CreateLoyaltyPointsProductDto } from './create-loyalty-points-product.dto';

export class UpdateLoyaltyPointsProductDto extends PartialType(CreateLoyaltyPointsProductDto) {}
