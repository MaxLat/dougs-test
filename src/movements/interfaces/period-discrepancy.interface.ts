import type { Movement } from './movement.interface';
import type { DiscrepancyType } from '../enums/discrepancy-type.enum';
import type { IssueSummary } from './issue-summary.interface';
import type { ValidationIssue } from './validation-issue.interface';

export interface PeriodDiscrepancy {
  periodStart: Date;
  periodEnd: Date;
  expectedDifference: number;
  actualDifference: number;
  discrepancy: number;
  discrepancyType: DiscrepancyType | null;
  movementsInPeriod: Movement[];
  summary: IssueSummary;
  issues: ValidationIssue[];
}
