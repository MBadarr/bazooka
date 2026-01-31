import { PartialType } from '@nestjs/swagger';
import { CreateBannerDto } from './create-banner.dto';

export class UpdateBannerDto extends PartialType(CreateBannerDto) {
  // The validation will be inherited from CreateBannerDto
  // PartialType makes all fields optional but preserves validation decorators
}
