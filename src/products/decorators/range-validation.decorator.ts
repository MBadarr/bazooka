import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  ValidationArguments,
} from 'class-validator';

@ValidatorConstraint({ name: 'isValidPriceRange', async: false })
export class IsValidPriceRangeConstraint implements ValidatorConstraintInterface {
  validate(value: any, args: ValidationArguments) {
    const object = args.object as any;
    const minPrice = object.minPrice;
    const maxPrice = object.maxPrice;

    // If both min and max are provided, min should be less than or equal to max
    if (minPrice !== undefined && maxPrice !== undefined) {
      return minPrice <= maxPrice;
    }

    return true; // If only one is provided, it's valid
  }

  defaultMessage(args: ValidationArguments) {
    return 'Minimum price must be less than or equal to maximum price';
  }
}

@ValidatorConstraint({ name: 'isValidDiscountRange', async: false })
export class IsValidDiscountRangeConstraint implements ValidatorConstraintInterface {
  validate(value: any, args: ValidationArguments) {
    const object = args.object as any;
    const minDiscount = object.minDiscount;
    const maxDiscount = object.maxDiscount;

    // If both min and max are provided, min should be less than or equal to max
    if (minDiscount !== undefined && maxDiscount !== undefined) {
      return minDiscount <= maxDiscount;
    }

    return true; // If only one is provided, it's valid
  }

  defaultMessage(args: ValidationArguments) {
    return 'Minimum discount must be less than or equal to maximum discount';
  }
}

export function IsValidPriceRange(validationOptions?: ValidationOptions) {
  return function (object: Object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      constraints: [],
      validator: IsValidPriceRangeConstraint,
    });
  };
}

export function IsValidDiscountRange(validationOptions?: ValidationOptions) {
  return function (object: Object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      constraints: [],
      validator: IsValidDiscountRangeConstraint,
    });
  };
}
