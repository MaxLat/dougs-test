import type { InsufficientDataReason } from '../constants/error-codes.constant';

export interface InsufficientDataResponse {
  message: 'Insufficient data for validation';
  reason: InsufficientDataReason;
}
