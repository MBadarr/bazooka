import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  ValidationArguments,
} from 'class-validator';

@ValidatorConstraint({ name: 'isValidDiscountValue', async: false })
export class IsValidDiscountValueConstraint implements ValidatorConstraintInterface {
  validate(value: any, args: ValidationArguments) {
    if (typeof value !== 'number' || value < 0) {
      return false;
    }

    // Only percentage discounts are allowed (0-100)
    return value >= 0 && value <= 100;
  }

  defaultMessage(args: ValidationArguments) {
    return 'Discount value must be between 0 and 100 for percentage discounts';
  }
}

export function IsValidDiscountValue(validationOptions?: ValidationOptions) {
  return function (object: Object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      constraints: [],
      validator: IsValidDiscountValueConstraint,
    });
  };
}
