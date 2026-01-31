import { ApiProperty } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsString,
  IsOptional,
  IsUrl,
  IsEmail,
  IsArray,
  ArrayNotEmpty,
} from 'class-validator';

export class GoogleLoginDto {
  @ApiProperty({
    description: 'User full name from Google account',
    example: 'John Doe',
    required: false,
  })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({
    description: 'User email from Google account',
    example: 'johndoe@gmail.com',
    required: true, // Make email required for Google login
  })
  @IsNotEmpty()
  @IsEmail()
  email!: string;

  @ApiProperty({
    description: 'Profile photo URL from Google account',
    example: 'https://lh3.googleusercontent.com/a-/AOh14GjU...',
    required: false,
  })
  @IsOptional()
  @IsUrl()
  photoUrl?: string;

  @ApiProperty({
    description: 'Roles assigned to the user',
    example: ['client'],
    required: false,
  })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  roles?: string[];
}
