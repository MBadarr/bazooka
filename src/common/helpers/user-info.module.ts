import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UserInfoHelper } from './user-info.helper';
import { User, UserSchema } from '../../users/schemas/user.schema';

@Module({
  imports: [MongooseModule.forFeature([{ name: User.name, schema: UserSchema }])],
  providers: [UserInfoHelper],
  exports: [UserInfoHelper],
})
export class UserInfoModule {}
