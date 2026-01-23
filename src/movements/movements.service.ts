import { Injectable } from '@nestjs/common';
import type { Movement } from './interfaces/movement.interface';
import type { Checkpoint } from './interfaces/checkpoint.interface';
import type { InitialState } from './interfaces/initial-state.interface';
import type { ValidationResponse } from './types/validation-response.type';
import type { PeriodDiscrepancy } from './interfaces/period-discrepancy.interface';
import type { ValidationIssue } from './interfaces/validation-issue.interface';
import type { UncoveredMovements } from './interfaces/uncovered-movements.interface';
import type { IssueSummary } from './interfaces/issue-summary.interface';
import { DiscrepancyType } from './enums/discrepancy-type.enum';
import {
  RESPONSE_STATUS,
  DiscrepancyErrorCode,
  IssueSeverity,
  InsufficientDataReason,
  InvalidDataReason,
} from './constants/error-codes.constant';

@Injectable()
export class MovementsService {
  validateMovements(
    movements: Movement[],
    checkpoints: Checkpoint[],
    initialState?: InitialState,
  ): ValidationResponse {
    const effectiveCheckpoints: Checkpoint[] = initialState
      ? [
          { date: initialState.date, balance: initialState.balance },
          ...checkpoints,
        ]
      : checkpoints;

    if (effectiveCheckpoints.length < 2) {
      return {
        message: RESPONSE_STATUS.INSUFFICIENT_DATA,
        reason: InsufficientDataReason.NEED_TWO_CHECKPOINTS_OR_INITIAL_STATE,
      };
    }

    if (initialState && checkpoints.length > 0) {
      const firstCheckpointDate = new Date(
        Math.min(...checkpoints.map((c) => new Date(c.date).getTime())),
      );
      if (new Date(initialState.date) >= firstCheckpointDate) {
        return {
          message: RESPONSE_STATUS.INVALID_DATA,
          reason: InvalidDataReason.INITIAL_STATE_AFTER_CHECKPOINT,
        };
      }
    }

    const sortedCheckpoints = [...effectiveCheckpoints].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    );

    const sortedMovements = [...movements].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    );

    const discrepancies: PeriodDiscrepancy[] = [];

    for (let i = 0; i < sortedCheckpoints.length - 1; i++) {
      const startCheckpoint = sortedCheckpoints[i];
      const endCheckpoint = sortedCheckpoints[i + 1];

      const periodResult = this.validatePeriod(
        startCheckpoint,
        endCheckpoint,
        sortedMovements,
      );

      if (periodResult !== null) {
        discrepancies.push(periodResult);
      }
    }

    const uncoveredMovements = this.getUncoveredMovements(
      sortedMovements,
      sortedCheckpoints,
    );

    if (discrepancies.length === 0) {
      return {
        message: RESPONSE_STATUS.ACCEPTED,
        uncoveredMovements,
      };
    }

    return {
      message: RESPONSE_STATUS.VALIDATION_FAILED,
      reasons: discrepancies,
      uncoveredMovements,
    };
  }

  private getUncoveredMovements(
    movements: Movement[],
    checkpoints: Checkpoint[],
  ): UncoveredMovements {
    const firstCheckpointDate = new Date(checkpoints[0].date);
    const lastCheckpointDate = new Date(
      checkpoints[checkpoints.length - 1].date,
    );

    const before = movements.filter(
      (m) => new Date(m.date) < firstCheckpointDate,
    );

    const after = movements.filter(
      (m) => new Date(m.date) > lastCheckpointDate,
    );

    return { before, after };
  }

  private validatePeriod(
    startCheckpoint: Checkpoint,
    endCheckpoint: Checkpoint,
    movements: Movement[],
  ): PeriodDiscrepancy | null {
    const startDate = new Date(startCheckpoint.date);
    const endDate = new Date(endCheckpoint.date);

    const movementsInPeriod = movements.filter((m) => {
      const movementDate = new Date(m.date);
      return movementDate >= startDate && movementDate <= endDate;
    });

    const structuralIssues: ValidationIssue[] = [];
    this.detectDuplicateIds(movementsInPeriod, structuralIssues);
    this.detectExactDuplicates(movementsInPeriod, structuralIssues);

    const actualDifference = movementsInPeriod.reduce(
      (sum, m) => sum + m.amount,
      0,
    );
    const expectedDifference = endCheckpoint.balance - startCheckpoint.balance;

    const tolerance = 0.001;
    const hasBalanceDiscrepancy =
      Math.abs(actualDifference - expectedDifference) > tolerance;

    if (!hasBalanceDiscrepancy && structuralIssues.length === 0) {
      return null;
    }

    const discrepancy = actualDifference - expectedDifference;
    const discrepancyType = hasBalanceDiscrepancy
      ? discrepancy > 0
        ? DiscrepancyType.EXCESS
        : DiscrepancyType.SHORTAGE
      : null;

    const issues = this.generateIssues(
      discrepancyType,
      discrepancy,
      movementsInPeriod,
      structuralIssues,
    );

    return {
      periodStart: startCheckpoint.date,
      periodEnd: endCheckpoint.date,
      expectedDifference: this.roundToTwoDecimals(expectedDifference),
      actualDifference: this.roundToTwoDecimals(actualDifference),
      discrepancy: this.roundToTwoDecimals(discrepancy),
      discrepancyType,
      movementsInPeriod,
      summary: this.generateSummary(issues),
      issues,
    };
  }

  private generateSummary(issues: ValidationIssue[]): IssueSummary {
    const summary = { total: issues.length, high: 0, medium: 0 };
    issues.forEach((i) => {
      if (i.severity === IssueSeverity.HIGH) summary.high++;
      else if (i.severity === IssueSeverity.MEDIUM) summary.medium++;
    });
    return summary;
  }

  private generateIssues(
    type: DiscrepancyType | null,
    discrepancy: number,
    movements: Movement[],
    structuralIssues: ValidationIssue[],
  ): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    const absDiscrepancy = this.roundToTwoDecimals(Math.abs(discrepancy));

    if (type === DiscrepancyType.EXCESS) {
      issues.push({
        code: DiscrepancyErrorCode.EXCESS,
        severity: IssueSeverity.HIGH,
        data: { amount: absDiscrepancy },
      });
    } else if (type === DiscrepancyType.SHORTAGE) {
      issues.push({
        code: DiscrepancyErrorCode.SHORTAGE,
        severity: IssueSeverity.HIGH,
        data: { amount: absDiscrepancy },
      });
    }

    // Ajouter les anomalies structurelles (HIGH)
    issues.push(...structuralIssues);

    // MEDIUM: Détection de montants et labels dupliqués (seulement si écart de balance)
    if (type !== null) {
      this.detectDuplicateAmounts(movements, issues);
      this.detectDuplicateLabels(movements, issues);
    }

    return issues;
  }

  private detectDuplicateIds(
    movements: Movement[],
    issues: ValidationIssue[],
  ): void {
    const idCounts = new Map<number, number>();

    movements.forEach((m) => {
      idCounts.set(m.id, (idCounts.get(m.id) ?? 0) + 1);
    });

    idCounts.forEach((count, id) => {
      if (count > 1) {
        issues.push({
          code: DiscrepancyErrorCode.DUPLICATE_ID_DETECTED,
          severity: IssueSeverity.HIGH,
          data: {
            movementId: id,
            occurrences: count,
          },
        });
      }
    });
  }

  private detectExactDuplicates(
    movements: Movement[],
    issues: ValidationIssue[],
  ): void {
    const duplicateGroups = new Map<string, Movement[]>();

    movements.forEach((m) => {
      const key = JSON.stringify([
        new Date(m.date).toISOString(),
        m.amount,
        m.label,
      ]);
      const group = duplicateGroups.get(key) ?? [];
      group.push(m);
      duplicateGroups.set(key, group);
    });

    duplicateGroups.forEach((group) => {
      if (group.length > 1) {
        issues.push({
          code: DiscrepancyErrorCode.DUPLICATE_MOVEMENT_DETECTED,
          severity: IssueSeverity.HIGH,
          data: {
            date: group[0].date,
            amount: group[0].amount,
            label: group[0].label,
            movementIds: group.map((m) => m.id),
          },
        });
      }
    });
  }

  private detectDuplicateAmounts(
    movements: Movement[],
    issues: ValidationIssue[],
  ): void {
    const amountCounts = new Map<number, Movement[]>();

    movements.forEach((m) => {
      const group = amountCounts.get(m.amount) ?? [];
      group.push(m);
      amountCounts.set(m.amount, group);
    });

    amountCounts.forEach((mvmts, amount) => {
      if (mvmts.length > 1) {
        issues.push({
          code: DiscrepancyErrorCode.DUPLICATE_AMOUNT_DETECTED,
          severity: IssueSeverity.MEDIUM,
          data: {
            count: mvmts.length,
            amount,
            movementIds: mvmts.map((m) => m.id),
          },
        });
      }
    });
  }

  private detectDuplicateLabels(
    movements: Movement[],
    issues: ValidationIssue[],
  ): void {
    const labelCounts = new Map<string, Movement[]>();

    movements.forEach((m) => {
      const group = labelCounts.get(m.label) ?? [];
      group.push(m);
      labelCounts.set(m.label, group);
    });

    labelCounts.forEach((mvmts, label) => {
      if (mvmts.length > 1) {
        issues.push({
          code: DiscrepancyErrorCode.DUPLICATE_LABEL_DETECTED,
          severity: IssueSeverity.MEDIUM,
          data: {
            count: mvmts.length,
            label,
            movementIds: mvmts.map((m) => m.id),
          },
        });
      }
    });
  }

  private roundToTwoDecimals(value: number): number {
    return Math.round(value * 100) / 100;
  }
}
