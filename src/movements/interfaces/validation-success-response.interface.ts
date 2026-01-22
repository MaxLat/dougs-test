import type { UncoveredMovements } from './uncovered-movements.interface';

export interface ValidationSuccessResponse {
  message: 'Accepted';
  uncoveredMovements?: UncoveredMovements;
}
