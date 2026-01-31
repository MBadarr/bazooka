import { PartialType } from '@nestjs/swagger';
import { AdminCreateVendorSubscriptionDto } from './admin-create-vendor-subscription.dto';

export class AdminUpdateVendorSubscriptionDto extends PartialType(
  AdminCreateVendorSubscriptionDto
) {
  // All fields from AdminCreateVendorSubscriptionDto are now optional for updates
}
