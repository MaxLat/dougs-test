import type { InvalidDataReason } from '../constants/error-codes.constant';

export interface InvalidDataResponse {
  message: 'Invalid data';
  reason: InvalidDataReason;
}
