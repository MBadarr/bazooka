import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  ValidationArguments,
} from 'class-validator';

@ValidatorConstraint({ name: 'conditionalFieldValidation', async: false })
export class ConditionalFieldValidationConstraint implements ValidatorConstraintInterface {
  validate(value: any, args: ValidationArguments) {
    const [relatedPropertyName, shouldBePresent] = args.constraints;
    const relatedValue = (args.object as any)[relatedPropertyName];

    // If the control field is false, the dependent field should not be present
    if (relatedValue === false && value !== undefined && value !== null) {
      return false;
    }

    // If the control field is true, the dependent field should be present
    if (relatedValue === true && (value === undefined || value === null)) {
      return false;
    }

    return true;
  }

  defaultMessage(args: ValidationArguments) {
    const [relatedPropertyName, shouldBePresent] = args.constraints;
    const relatedValue = (args.object as any)[relatedPropertyName];

    if (relatedValue === false) {
      return `${args.property} should not be provided when ${relatedPropertyName} is false`;
    }

    if (relatedValue === true) {
      return `${args.property} is required when ${relatedPropertyName} is true`;
    }

    return `${args.property} validation failed`;
  }
}

export function ConditionalFieldValidation(
  property: string,
  shouldBePresent: boolean,
  validationOptions?: ValidationOptions
) {
  return function (object: Object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      constraints: [property, shouldBePresent],
      validator: ConditionalFieldValidationConstraint,
    });
  };
}
