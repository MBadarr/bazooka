import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { s3Provider } from './s3.provider';
import { S3Service } from './s3.service';
import { S3Controller } from './s3.controller';
import { File, FileSchema } from './schemas/file.schema';

@Module({
  imports: [MongooseModule.forFeature([{ name: File.name, schema: FileSchema }])],
  providers: [s3Provider, S3Service],
  controllers: [S3Controller],
  exports: [S3Service],
})
export class S3Module {}
