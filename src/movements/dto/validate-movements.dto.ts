import { Type } from 'class-transformer';
import {
  IsArray,
  ValidateNested,
  ArrayMinSize,
  IsOptional,
} from 'class-validator';
import { MovementDto } from './movement.dto';
import { CheckpointDto } from './checkpoint.dto';
import { InitialStateDto } from './initial-state.dto';
import { ValidationErrorCode } from '../constants/error-codes.constant';

export class ValidateMovementsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @ArrayMinSize(1, {
    message: ValidationErrorCode.AT_LEAST_ONE_MOVEMENT,
  })
  @Type(() => MovementDto)
  movements: MovementDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @ArrayMinSize(1, {
    message: ValidationErrorCode.AT_LEAST_ONE_CHECKPOINT,
  })
  @Type(() => CheckpointDto)
  balances: CheckpointDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => InitialStateDto)
  initialState?: InitialStateDto;
}
