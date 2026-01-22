import { Type } from 'class-transformer';
import {
  IsDate,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsString,
  Matches,
  MaxLength,
  Min,
  Validate,
} from 'class-validator';
import { IsNotZeroConstraint } from '../validators/is-not-zero.validator';
import { ValidationErrorCode } from '../constants/error-codes.constant';

export class MovementDto {
  @IsInt()
  @Min(1)
  id: number;

  @IsDate()
  @Type(() => Date)
  date: Date;

  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: ValidationErrorCode.LABEL_MUST_HAVE_CONTENT })
  @MaxLength(255)
  label: string;

  @IsNumber()
  @Validate(IsNotZeroConstraint)
  amount: number;
}
