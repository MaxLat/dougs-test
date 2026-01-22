import type { ValidationSuccessResponse } from '../interfaces/validation-success-response.interface';
import type { ValidationFailureResponse } from '../interfaces/validation-failure-response.interface';
import type { InsufficientDataResponse } from '../interfaces/insufficient-data-response.interface';
import type { InvalidDataResponse } from '../interfaces/invalid-data-response.interface';

export type ValidationResponse =
  | ValidationSuccessResponse
  | ValidationFailureResponse
  | InsufficientDataResponse
  | InvalidDataResponse;
