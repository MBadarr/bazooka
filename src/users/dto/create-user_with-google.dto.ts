import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, IsUrl } from 'class-validator';

export class CreateUserDtoWithGoogle {
  @ApiProperty({ example: 'johndoe@gmail.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'John Doe', required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ example: 'https://lh3.googleusercontent.com/a-/AOh14GjU...', required: false })
  @IsOptional()
  @IsUrl()
  photoUrl?: string;

  // internal only: will be set from Google sub, not provided by client
  passwordHash!: string;

  provider: 'google' = 'google';

  roles: string[] = ['client'];

  metadata?: Record<string, any>;

  registrationType: 'google' = 'google';
}
