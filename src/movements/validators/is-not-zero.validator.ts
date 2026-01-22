import {
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { ValidationErrorCode } from '../constants/error-codes.constant';

@ValidatorConstraint({ name: 'isNotZero', async: false })
export class IsNotZeroConstraint implements ValidatorConstraintInterface {
  validate(value: number): boolean {
    return value !== 0;
  }

  defaultMessage(): string {
    return ValidationErrorCode.AMOUNT_CANNOT_BE_ZERO;
  }
}
