import {
  IsString,
  IsNotEmpty,
  Matches,
  IsEmail,
  IsArray,
  ArrayNotEmpty,
  IsEnum,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '../schemas/user.enums';

export class CreateSubAdminDto {
  @ApiProperty({ example: '+15551234567', description: 'Phone number in E.164 format' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\+[1-9]\d{1,14}$/, { message: 'phone must be in E.164 format (e.g. +15551234567)' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  phoneE164!: string;

  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  email!: string;

  @ApiProperty({
    enum: UserRole,
    isArray: true,
    example: [UserRole.SUB_ADMIN],
    description: 'Roles array - should contain sub_admin',
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsEnum(UserRole, { each: true })
  roles!: UserRole[];

  @ApiProperty({ example: 'Password', description: 'Password for the sub-admin account' })
  @IsString()
  @IsNotEmpty()
  password!: string;
}
