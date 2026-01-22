import type { PeriodDiscrepancy } from './period-discrepancy.interface';
import type { UncoveredMovements } from './uncovered-movements.interface';

export interface ValidationFailureResponse {
  message: 'Validation failed';
  reasons: PeriodDiscrepancy[];
  uncoveredMovements?: UncoveredMovements;
}
