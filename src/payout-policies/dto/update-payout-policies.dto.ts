import { PartialType } from '@nestjs/mapped-types';
import { CreatePayoutPoliciesDto } from './create-payout-policies.dto';

export class UpdatePayoutPoliciesDto extends PartialType(CreatePayoutPoliciesDto) {}
