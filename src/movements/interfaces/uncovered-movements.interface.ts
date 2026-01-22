import type { Movement } from './movement.interface';

export interface UncoveredMovements {
  before: Movement[];
  after: Movement[];
}
