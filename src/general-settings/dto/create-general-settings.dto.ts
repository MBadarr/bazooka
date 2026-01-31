import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsString, MaxLength } from 'class-validator';

export class CreateGeneralSettingsDto {
  @ApiProperty({ description: 'Name of the application/company', maxLength: 100 })
  @IsString()
  @MaxLength(100)
  name!: string;

  @ApiProperty({ description: 'Contact email', maxLength: 100 })
  @IsString()
  @IsEmail()
  @MaxLength(100)
  email!: string;

  @ApiProperty({ description: 'Contact phone number', maxLength: 20 })
  @IsString()
  @MaxLength(20)
  phone!: string;

  @ApiProperty({ description: 'Maintenance mode status' })
  @IsBoolean()
  maintenance_mode!: boolean;
}
