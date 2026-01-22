import type {
  DiscrepancyErrorCode,
  IssueSeverity,
} from '../constants/error-codes.constant';
import type { ValidationIssueData } from '../types/validation-issue-data.type';

export interface ValidationIssue {
  code: DiscrepancyErrorCode;
  severity: IssueSeverity;
  data: ValidationIssueData;
}
