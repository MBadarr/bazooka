import {
  registerDecorator,
  ValidationOptions,
  ValidationArguments,
  IsOptional,
  Matches,
  MinLength,
  IsEmail,
  IsNotEmpty,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';

/**
 * Class-level decorator factory that ensures at least one of the provided properties is present.
 * Usage: @AtLeastOneOf(['phoneE164', 'email'], { message: 'Either phoneE164 or email must be provided' })
 */
function AtLeastOneOf(properties: string[], validationOptions?: ValidationOptions) {
  return function (object: Object, propertyName: string) {
    registerDecorator({
      name: 'atLeastOneOf',
      target: object.constructor,
      propertyName,
      constraints: [properties],
      options: validationOptions,
      validator: {
        validate(_: any, args: ValidationArguments) {
          const obj = args.object as any;
          const props: string[] = args.constraints[0];
          return props.some((p) => {
            const v = obj[p];
            return v !== undefined && v !== null && String(v).trim() !== '';
          });
        },
        defaultMessage(args: ValidationArguments) {
          const props: string[] = args.constraints[0];
          return `Either ${props.join(' or ')} must be provided.`;
        },
      },
    });
  };
}

export class LoginDto {
  @ApiProperty({
    example: '+15551234567',
    description: 'Phone number in E.164 format',
    required: false,
  })
  @IsOptional()
  @Transform(({ obj, value }) => {
    const isE164 = (s: any) => typeof s === 'string' && /^\+[1-9]\d{1,14}$/.test(s.trim());
    if (isE164(value)) return String(value).trim();
    const aliases = [obj?.phoneE164, obj?.phone, obj?.phoneNumber, obj?.msisdn, obj?.mobile];
    const candidate = aliases?.find((v) => isE164(v));
    return candidate ? String(candidate).trim() : undefined;
  })
  @Matches(/^\+[1-9]\d{1,14}$/, {
    message: 'phone must be in E.164 format (eg. +15551234567)',
  })
  phoneE164?: string;

  @ApiProperty({
    example: 'user@example.com',
    description: 'User email address',
    required: false,
  })
  @IsOptional()
  @Transform(({ obj, value }) => {
    const aliases = [
      value,
      obj?.email,
      obj?.username,
      obj?.user,
      obj?.userEmail,
      obj?.emailAddress,
      obj?.login,
      obj?.loginId,
    ];
    const candidate = aliases?.find((v) => typeof v === 'string' && v.includes('@'));
    return candidate ? String(candidate).trim().toLowerCase() : undefined;
  })
  @IsEmail({}, { message: 'email must be a valid email address' })
  email?: string;

  @ApiProperty({
    example: 'Password',
    description: 'Password must be at least 8 characters',
  })
  @Transform(({ obj, value }) => {
    const aliases = [value, obj?.password, obj?.pass, obj?.pwd];
    const candidate = aliases?.find((v) => typeof v === 'string' && String(v).trim() !== '');
    return candidate ? String(candidate).trim() : value;
  })
  @IsNotEmpty()
  @MinLength(8, { message: 'password must be at least 8 characters' })
  password!: string;

  // attach the class-level validator to a dummy/private property so swagger remains clean
  @AtLeastOneOf(['phoneE164', 'email'], {
    message: 'Either phoneE164 or email must be provided',
  })
  private _contactCheck?: any;
}
