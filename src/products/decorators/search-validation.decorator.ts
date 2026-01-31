import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  ValidationArguments,
} from 'class-validator';

@ValidatorConstraint({ name: 'isValidSearchTerm', async: false })
export class IsValidSearchTermConstraint implements ValidatorConstraintInterface {
  validate(value: any, args: ValidationArguments) {
    // Allow undefined, null, empty string, or non-empty strings
    if (value === undefined || value === null || value === '') {
      return true;
    }

    // If it's a string, check if it's not just whitespace
    if (typeof value === 'string') {
      return value.trim().length > 0;
    }

    return false;
  }

  defaultMessage(args: ValidationArguments) {
    return 'Search term must be a non-empty string or empty string';
  }
}

export function IsValidSearchTerm(validationOptions?: ValidationOptions) {
  return function (object: Object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      constraints: [],
      validator: IsValidSearchTermConstraint,
    });
  };
}
