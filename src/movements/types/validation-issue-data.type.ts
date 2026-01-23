import type { DiscrepancyAmountData } from '../interfaces/discrepancy-amount-data.interface';
import type { DuplicateIdData } from '../interfaces/duplicate-id-data.interface';
import type { DuplicateMovementData } from '../interfaces/duplicate-movement-data.interface';
import type { DuplicateAmountData } from '../interfaces/duplicate-amount-data.interface';
import type { DuplicateLabelData } from '../interfaces/duplicate-label-data.interface';

export type ValidationIssueData =
  | DiscrepancyAmountData
  | DuplicateIdData
  | DuplicateMovementData
  | DuplicateAmountData
  | DuplicateLabelData;
