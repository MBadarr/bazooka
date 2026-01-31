import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MyFatoorahController } from './myfatoorah.controller';
import { MyFatoorahService } from './myfatoorah.service';
import { Payment, PaymentSchema } from './schemas';
import { WebhookEvent, WebhookEventSchema } from './schemas';
import { PaymentStatusHistory, PaymentStatusHistorySchema } from './schemas';
import { Order, OrderSchema } from '../orders/schemas';
import { VendorSubscription, VendorSubscriptionSchema } from '../subscriptions/schemas';
import { InventoryModule } from '../inventory';
import { User, UserSchema } from '../users/schemas/user.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Payment.name, schema: PaymentSchema },
      { name: WebhookEvent.name, schema: WebhookEventSchema },
      { name: PaymentStatusHistory.name, schema: PaymentStatusHistorySchema },
      { name: Order.name, schema: OrderSchema },
      { name: VendorSubscription.name, schema: VendorSubscriptionSchema },
      { name: User.name, schema: UserSchema },
    ]),
    forwardRef(() => InventoryModule),
  ],
  controllers: [MyFatoorahController],
  providers: [MyFatoorahService],
  exports: [MyFatoorahService],
})
export class MyFatoorahModule {}
