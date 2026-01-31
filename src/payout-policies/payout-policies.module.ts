import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PayoutPoliciesController } from './payout-policies.controller';
import { PayoutPoliciesService } from './payout-policies.service';
import { PayoutPolicies, PayoutPoliciesSchema } from './schemas/payout-policies.schema';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: PayoutPolicies.name, schema: PayoutPoliciesSchema }]),
  ],
  controllers: [PayoutPoliciesController],
  providers: [PayoutPoliciesService],
  exports: [PayoutPoliciesService],
})
export class PayoutPoliciesModule {}
