import {
  Controller,
  Post,
  Body,
  HttpStatus,
  HttpException,
} from '@nestjs/common';
import { MovementsService } from './movements.service';
import { ValidateMovementsDto } from './dto/validate-movements.dto';
import type { ValidationResponse } from './types/validation-response.type';
import { RESPONSE_STATUS } from './constants/error-codes.constant';

@Controller('movements')
export class MovementsController {
  constructor(private readonly movementsService: MovementsService) {}

  @Post('validation')
  validateMovements(@Body() dto: ValidateMovementsDto): ValidationResponse {
    const result = this.movementsService.validateMovements(
      dto.movements,
      dto.balances,
      dto.initialState,
    );

    if (result.message === RESPONSE_STATUS.VALIDATION_FAILED) {
      throw new HttpException(result, HttpStatus.UNPROCESSABLE_ENTITY);
    }

    if (
      result.message === RESPONSE_STATUS.INSUFFICIENT_DATA ||
      result.message === RESPONSE_STATUS.INVALID_DATA
    ) {
      throw new HttpException(result, HttpStatus.BAD_REQUEST);
    }

    return result;
  }
}
