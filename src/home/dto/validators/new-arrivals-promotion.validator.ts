import { registerDecorator, ValidationOptions, ValidationArguments } from 'class-validator';

// Custom validator for newArrivals and promotionId relationship
export function IsValidNewArrivalsPromotionId(validationOptions?: ValidationOptions) {
  return function (object: Object, propertyName: string) {
    registerDecorator({
      name: 'isValidNewArrivalsPromotionId',
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      validator: {
        validate(value: any, args: ValidationArguments) {
          const obj = args.object as any;
          const newArrivals = obj.newArrivals;

          // If newArrivals is true, promotionId should be empty/null
          if (newArrivals === true) {
            return !value || value === '';
          }

          // If newArrivals is false, promotionId should be provided and valid
          if (newArrivals === false) {
            return value && value !== '';
          }

          // If newArrivals is undefined, allow any value (will be handled by service)
          return true;
        },
        defaultMessage(args: ValidationArguments) {
          const obj = args.object as any;
          const newArrivals = obj.newArrivals;

          if (newArrivals === true) {
            return 'promotionId must be empty when newArrivals is true';
          }

          if (newArrivals === false) {
            return 'promotionId is required when newArrivals is false';
          }

          return 'Invalid promotionId value';
        },
      },
    });
  };
}
