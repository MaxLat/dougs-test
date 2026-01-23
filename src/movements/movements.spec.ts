import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../app.module';
import type { ValidationIssue } from './interfaces/validation-issue.interface';
import { DiscrepancyErrorCode } from './constants/error-codes.constant';
import type { ValidationSuccessResponse } from './interfaces/validation-success-response.interface';
import type { ValidationFailureResponse } from './interfaces/validation-failure-response.interface';
import type { InsufficientDataResponse } from './interfaces/insufficient-data-response.interface';
import type { InvalidDataResponse } from './interfaces/invalid-data-response.interface';

describe('MovementsController (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
        transformOptions: {
          enableImplicitConversion: true,
        },
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /movements/validation', () => {
    describe('Successful validation', () => {
      it('should accept valid movements across multiple periods', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              {
                id: 1,
                date: '2024-01-15',
                label: 'Vente produit A',
                amount: 500,
              },
              {
                id: 2,
                date: '2024-01-20',
                label: 'Achat fournitures',
                amount: -200,
              },
              {
                id: 3,
                date: '2024-02-05',
                label: 'Vente produit B',
                amount: 300,
              },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1300 },
              { date: '2024-03-01', balance: 1600 },
            ],
          })
          .expect(201)
          .expect((res) => {
            const body = res.body as ValidationSuccessResponse;
            expect(body.message).toBe('Accepted');
          });
      });

      it('should accept with initialState instead of two checkpoints', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente', amount: 500 },
            ],
            balances: [{ date: '2024-02-01', balance: 1500 }],
            initialState: {
              date: '2024-01-01',
              balance: 1000,
            },
          })
          .expect(201)
          .expect((res) => {
            const body = res.body as ValidationSuccessResponse;
            expect(body.message).toBe('Accepted');
          });
      });

      it('should report uncovered movements before and after checkpoints', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              {
                id: 1,
                date: '2023-12-15',
                label: 'Before period',
                amount: 100,
              },
              { id: 2, date: '2024-01-15', label: 'In period', amount: 500 },
              {
                id: 3,
                date: '2024-03-15',
                label: 'After period',
                amount: 200,
              },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(201)
          .expect((res) => {
            expect((res.body as ValidationSuccessResponse).message).toBe(
              'Accepted',
            );
            expect(
              (res.body as ValidationSuccessResponse).uncoveredMovements!
                .before,
            ).toHaveLength(1);
            expect(
              (res.body as ValidationSuccessResponse).uncoveredMovements!.after,
            ).toHaveLength(1);
          });
      });

      it('should tolerate floating point rounding errors', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente', amount: 333.33 },
              { id: 2, date: '2024-01-16', label: 'Vente', amount: 333.33 },
              { id: 3, date: '2024-01-17', label: 'Vente', amount: 333.34 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 2000 },
            ],
          })
          .expect(201)
          .expect((res) => {
            const body = res.body as ValidationSuccessResponse;
            expect(body.message).toBe('Accepted');
          });
      });

      it('should include movement on end checkpoint date', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-02-01', label: 'Exact sale', amount: 500 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(201)
          .expect((res) => {
            const body = res.body as ValidationSuccessResponse;
            expect(body.message).toBe('Accepted');
          });
      });

      it('should accept negative amounts (expenses)', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Expense', amount: -500 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 500 },
            ],
          })
          .expect(201)
          .expect((res) => {
            const body = res.body as ValidationSuccessResponse;
            expect(body.message).toBe('Accepted');
          });
      });

      it('should accept negative balance (overdraft)', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              {
                id: 1,
                date: '2024-01-15',
                label: 'Large expense',
                amount: -1500,
              },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: -500 },
            ],
          })
          .expect(201)
          .expect((res) => {
            const body = res.body as ValidationSuccessResponse;
            expect(body.message).toBe('Accepted');
          });
      });

      it('should accept period without movements if balance is unchanged', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              {
                id: 1,
                date: '2024-03-15',
                label: 'Out of period',
                amount: 100,
              },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1000 },
            ],
          })
          .expect(201)
          .expect((res) => {
            expect((res.body as ValidationSuccessResponse).message).toBe(
              'Accepted',
            );
            expect(
              (res.body as ValidationSuccessResponse).uncoveredMovements!.after,
            ).toHaveLength(1);
          });
      });

      it('should accept very large amounts', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              {
                id: 1,
                date: '2024-01-15',
                label: 'Large transfer',
                amount: 999999999.99,
              },
            ],
            balances: [
              { date: '2024-01-01', balance: 0.01 },
              { date: '2024-02-01', balance: 1000000000 },
            ],
          })
          .expect(201)
          .expect((res) => {
            const body = res.body as ValidationSuccessResponse;
            expect(body.message).toBe('Accepted');
          });
      });

      it('should accept very small amounts (cents)', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              {
                id: 1,
                date: '2024-01-15',
                label: 'Micro payment',
                amount: 0.01,
              },
            ],
            balances: [
              { date: '2024-01-01', balance: 0 },
              { date: '2024-02-01', balance: 0.01 },
            ],
          })
          .expect(201)
          .expect((res) => {
            const body = res.body as ValidationSuccessResponse;
            expect(body.message).toBe('Accepted');
          });
      });

      it('should automatically sort unordered checkpoints', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Sale', amount: 500 },
            ],
            balances: [
              { date: '2024-02-01', balance: 1500 },
              { date: '2024-01-01', balance: 1000 },
            ],
          })
          .expect(201)
          .expect((res) => {
            const body = res.body as ValidationSuccessResponse;
            expect(body.message).toBe('Accepted');
          });
      });

      it('should automatically sort unordered movements', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 2, date: '2024-01-20', label: 'Sale B', amount: 200 },
              { id: 1, date: '2024-01-15', label: 'Sale A', amount: 300 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(201)
          .expect((res) => {
            const body = res.body as ValidationSuccessResponse;
            expect(body.message).toBe('Accepted');
          });
      });

      it('should handle many movements in a period', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-02', label: 'Mvt 1', amount: 10 },
              { id: 2, date: '2024-01-03', label: 'Mvt 2', amount: 10 },
              { id: 3, date: '2024-01-04', label: 'Mvt 3', amount: 10 },
              { id: 4, date: '2024-01-05', label: 'Mvt 4', amount: 10 },
              { id: 5, date: '2024-01-06', label: 'Mvt 5', amount: 10 },
              { id: 6, date: '2024-01-07', label: 'Mvt 6', amount: 10 },
              { id: 7, date: '2024-01-08', label: 'Mvt 7', amount: 10 },
              { id: 8, date: '2024-01-09', label: 'Mvt 8', amount: 10 },
              { id: 9, date: '2024-01-10', label: 'Mvt 9', amount: 10 },
              { id: 10, date: '2024-01-11', label: 'Mvt 10', amount: 10 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1100 },
            ],
          })
          .expect(201)
          .expect((res) => {
            const body = res.body as ValidationSuccessResponse;
            expect(body.message).toBe('Accepted');
          });
      });
    });

    describe('Insufficient data', () => {
      it('should reject with only one checkpoint and no initialState', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Sale', amount: 500 },
            ],
            balances: [{ date: '2024-02-01', balance: 1500 }],
          })
          .expect(400)
          .expect((res) => {
            expect((res.body as InsufficientDataResponse).message).toBe(
              'Insufficient data for validation',
            );
            expect((res.body as InsufficientDataResponse).reason).toBe(
              'NEED_TWO_CHECKPOINTS_OR_INITIAL_STATE',
            );
          });
      });

      it('should reject if initialState is after first checkpoint', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Sale', amount: 500 },
            ],
            balances: [{ date: '2024-01-01', balance: 1000 }],
            initialState: {
              date: '2024-02-01',
              balance: 1500,
            },
          })
          .expect(400)
          .expect((res) => {
            expect((res.body as InvalidDataResponse).message).toBe(
              'Invalid data',
            );
            expect((res.body as InvalidDataResponse).reason).toBe(
              'INITIAL_STATE_AFTER_CHECKPOINT',
            );
          });
      });

      it('should reject if initialState has same date as a checkpoint', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Sale', amount: 500 },
            ],
            balances: [{ date: '2024-01-01', balance: 1000 }],
            initialState: {
              date: '2024-01-01',
              balance: 1000,
            },
          })
          .expect(400)
          .expect((res) => {
            expect((res.body as InvalidDataResponse).message).toBe(
              'Invalid data',
            );
            expect((res.body as InvalidDataResponse).reason).toBe(
              'INITIAL_STATE_AFTER_CHECKPOINT',
            );
          });
      });
    });

    describe('DTO validation', () => {
      it('should reject empty movements array', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [],
            balances: [{ date: '2024-01-01', balance: 1000 }],
          })
          .expect(400);
      });

      it('should reject zero amount', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Test', amount: 0 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1000 },
            ],
          })
          .expect(400);
      });

      it('should reject empty or whitespace-only label', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: '   ', amount: 100 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1100 },
            ],
          })
          .expect(400);
      });

      it('should reject non-whitelisted property', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Sale', amount: 500 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
            extraField: 'should fail',
          })
          .expect(400);
      });

      it('should reject ID less than 1', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 0, date: '2024-01-15', label: 'Test', amount: 500 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(400);
      });

      it('should reject invalid date', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: 'not-a-date', label: 'Test', amount: 500 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(400);
      });

      it('should reject checkpoint without balance', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Test', amount: 500 },
            ],
            balances: [
              { date: '2024-01-01' },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(400);
      });

      it('should reject movement without label', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [{ id: 1, date: '2024-01-15', amount: 500 }],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(400);
      });
    });

    describe('Balance discrepancies', () => {
      it('should detect excess (too many movements)', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Sale', amount: 500 },
              { id: 2, date: '2024-01-20', label: 'Extra sale', amount: 100 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(422)
          .expect((res) => {
            expect((res.body as ValidationFailureResponse).message).toBe(
              'Validation failed',
            );
            expect(
              (res.body as ValidationFailureResponse).reasons[0]
                .discrepancyType,
            ).toBe('EXCESS');
            expect(
              (res.body as ValidationFailureResponse).reasons[0].discrepancy,
            ).toBe(100);
          });
      });

      it('should detect shortage (insufficient movements)', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Sale', amount: 300 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(422)
          .expect((res) => {
            expect((res.body as ValidationFailureResponse).message).toBe(
              'Validation failed',
            );
            expect(
              (res.body as ValidationFailureResponse).reasons[0]
                .discrepancyType,
            ).toBe('SHORTAGE');
            expect(
              (res.body as ValidationFailureResponse).reasons[0].discrepancy,
            ).toBe(-200);
          });
      });

      it('should detect shortage when no movements in period with balance change', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              {
                id: 1,
                date: '2024-03-15',
                label: 'Out of period',
                amount: 100,
              },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(422)
          .expect((res) => {
            expect((res.body as ValidationFailureResponse).message).toBe(
              'Validation failed',
            );
            expect(
              (res.body as ValidationFailureResponse).reasons[0]
                .discrepancyType,
            ).toBe('SHORTAGE');
            expect(
              (res.body as ValidationFailureResponse).reasons[0].discrepancy,
            ).toBe(-500);
          });
      });
    });

    describe('HIGH structural anomalies', () => {
      it('should detect duplicate IDs', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Sale A', amount: 250 },
              { id: 1, date: '2024-01-20', label: 'Sale B', amount: 250 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(422)
          .expect((res) => {
            expect((res.body as ValidationFailureResponse).message).toBe(
              'Validation failed',
            );
            const issues = (res.body as ValidationFailureResponse).reasons[0]
              .issues;
            expect(
              issues.some(
                (i: ValidationIssue) =>
                  i.code === DiscrepancyErrorCode.DUPLICATE_ID_DETECTED,
              ),
            ).toBe(true);
          });
      });

      it('should detect exact duplicate movements (same date, amount, label)', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Sale', amount: 500 },
              { id: 2, date: '2024-01-15', label: 'Sale', amount: 500 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 2000 },
            ],
          })
          .expect(422)
          .expect((res) => {
            expect((res.body as ValidationFailureResponse).message).toBe(
              'Validation failed',
            );
            const issues = (res.body as ValidationFailureResponse).reasons[0]
              .issues;
            expect(
              issues.some(
                (i: ValidationIssue) =>
                  i.code === DiscrepancyErrorCode.DUPLICATE_MOVEMENT_DETECTED,
              ),
            ).toBe(true);
          });
      });

      it('should detect duplicate IDs even when balance is correct', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Sale A', amount: 300 },
              { id: 1, date: '2024-01-20', label: 'Sale B', amount: 200 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(422)
          .expect((res) => {
            expect((res.body as ValidationFailureResponse).message).toBe(
              'Validation failed',
            );
            expect(
              (res.body as ValidationFailureResponse).reasons[0].discrepancy,
            ).toBe(0);
            expect(
              (res.body as ValidationFailureResponse).reasons[0]
                .discrepancyType,
            ).toBeNull();
            const issues = (res.body as ValidationFailureResponse).reasons[0]
              .issues;
            expect(
              issues.some(
                (i: ValidationIssue) =>
                  i.code === DiscrepancyErrorCode.DUPLICATE_ID_DETECTED,
              ),
            ).toBe(true);
          });
      });

      it('should detect duplicate movements even when balance is correct', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Sale', amount: 250 },
              { id: 2, date: '2024-01-15', label: 'Sale', amount: 250 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(422)
          .expect((res) => {
            expect((res.body as ValidationFailureResponse).message).toBe(
              'Validation failed',
            );
            expect(
              (res.body as ValidationFailureResponse).reasons[0]
                .discrepancyType,
            ).toBeNull();
            const issues = (res.body as ValidationFailureResponse).reasons[0]
              .issues;
            expect(
              issues.some(
                (i: ValidationIssue) =>
                  i.code === DiscrepancyErrorCode.DUPLICATE_MOVEMENT_DETECTED,
              ),
            ).toBe(true);
          });
      });

      it('should detect duplicate IDs alongside shortage', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Sale', amount: 200 },
              { id: 1, date: '2024-01-20', label: 'Other', amount: 100 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(422)
          .expect((res) => {
            expect((res.body as ValidationFailureResponse).message).toBe(
              'Validation failed',
            );
            expect(
              (res.body as ValidationFailureResponse).reasons[0]
                .discrepancyType,
            ).toBe('SHORTAGE');
            const issues = (res.body as ValidationFailureResponse).reasons[0]
              .issues;
            expect(
              issues.some(
                (i: ValidationIssue) =>
                  i.code === DiscrepancyErrorCode.SHORTAGE,
              ),
            ).toBe(true);
            expect(
              issues.some(
                (i: ValidationIssue) =>
                  i.code === DiscrepancyErrorCode.DUPLICATE_ID_DETECTED,
              ),
            ).toBe(true);
          });
      });
    });

    describe('MEDIUM structural anomalies', () => {
      it('should detect duplicate amounts on excess', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Sale A', amount: 300 },
              { id: 2, date: '2024-01-20', label: 'Sale B', amount: 300 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(422)
          .expect((res) => {
            expect((res.body as ValidationFailureResponse).message).toBe(
              'Validation failed',
            );
            expect(
              (res.body as ValidationFailureResponse).reasons[0]
                .discrepancyType,
            ).toBe('EXCESS');
            const issues = (res.body as ValidationFailureResponse).reasons[0]
              .issues;
            expect(
              issues.some(
                (i: ValidationIssue) =>
                  i.code === DiscrepancyErrorCode.DUPLICATE_AMOUNT_DETECTED,
              ),
            ).toBe(true);
          });
      });

      it('should detect duplicate amounts on shortage', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Sale A', amount: 100 },
              { id: 2, date: '2024-01-20', label: 'Sale B', amount: 100 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(422)
          .expect((res) => {
            expect((res.body as ValidationFailureResponse).message).toBe(
              'Validation failed',
            );
            expect(
              (res.body as ValidationFailureResponse).reasons[0]
                .discrepancyType,
            ).toBe('SHORTAGE');
            const issues = (res.body as ValidationFailureResponse).reasons[0]
              .issues;
            expect(
              issues.some(
                (i: ValidationIssue) =>
                  i.code === DiscrepancyErrorCode.DUPLICATE_AMOUNT_DETECTED,
              ),
            ).toBe(true);
          });
      });

      it('should detect duplicate labels on excess', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              {
                id: 1,
                date: '2024-01-15',
                label: 'Client transfer',
                amount: 300,
              },
              {
                id: 2,
                date: '2024-01-20',
                label: 'Client transfer',
                amount: 400,
              },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(422)
          .expect((res) => {
            expect((res.body as ValidationFailureResponse).message).toBe(
              'Validation failed',
            );
            expect(
              (res.body as ValidationFailureResponse).reasons[0]
                .discrepancyType,
            ).toBe('EXCESS');
            const issues = (res.body as ValidationFailureResponse).reasons[0]
              .issues;
            expect(
              issues.some(
                (i: ValidationIssue) =>
                  i.code === DiscrepancyErrorCode.DUPLICATE_LABEL_DETECTED,
              ),
            ).toBe(true);
          });
      });

      it('should detect duplicate labels on shortage', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              {
                id: 1,
                date: '2024-01-15',
                label: 'Client transfer',
                amount: 100,
              },
              {
                id: 2,
                date: '2024-01-20',
                label: 'Client transfer',
                amount: 100,
              },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(422)
          .expect((res) => {
            expect((res.body as ValidationFailureResponse).message).toBe(
              'Validation failed',
            );
            expect(
              (res.body as ValidationFailureResponse).reasons[0]
                .discrepancyType,
            ).toBe('SHORTAGE');
            const issues = (res.body as ValidationFailureResponse).reasons[0]
              .issues;
            expect(
              issues.some(
                (i: ValidationIssue) =>
                  i.code === DiscrepancyErrorCode.DUPLICATE_LABEL_DETECTED,
              ),
            ).toBe(true);
          });
      });

      it('should detect multiple groups of duplicate amounts', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-10', label: 'A', amount: 100 },
              { id: 2, date: '2024-01-11', label: 'B', amount: 100 },
              { id: 3, date: '2024-01-12', label: 'C', amount: 200 },
              { id: 4, date: '2024-01-13', label: 'D', amount: 200 },
              { id: 5, date: '2024-01-14', label: 'E', amount: 50 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(422)
          .expect((res) => {
            expect((res.body as ValidationFailureResponse).message).toBe(
              'Validation failed',
            );
            expect(
              (res.body as ValidationFailureResponse).reasons[0]
                .discrepancyType,
            ).toBe('EXCESS');
            const duplicateAmountIssues = (
              res.body as ValidationFailureResponse
            ).reasons[0].issues.filter(
              (i: ValidationIssue) =>
                i.code === DiscrepancyErrorCode.DUPLICATE_AMOUNT_DETECTED,
            );
            expect(duplicateAmountIssues).toHaveLength(2);
          });
      });
    });

    describe('Multi-period validation', () => {
      it('should return only invalid periods', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Sale', amount: 500 },
              { id: 2, date: '2024-02-15', label: 'Sale', amount: 200 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
              { date: '2024-03-01', balance: 1900 },
            ],
          })
          .expect(422)
          .expect((res) => {
            expect((res.body as ValidationFailureResponse).message).toBe(
              'Validation failed',
            );
            expect(
              (res.body as ValidationFailureResponse).reasons,
            ).toHaveLength(1);
            expect(
              (res.body as ValidationFailureResponse).reasons[0]
                .discrepancyType,
            ).toBe('SHORTAGE');
          });
      });

      it('should return all invalid periods', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Sale', amount: 600 },
              { id: 2, date: '2024-02-15', label: 'Sale', amount: 100 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
              { date: '2024-03-01', balance: 1700 },
            ],
          })
          .expect(422)
          .expect((res) => {
            expect((res.body as ValidationFailureResponse).message).toBe(
              'Validation failed',
            );
            expect(
              (res.body as ValidationFailureResponse).reasons,
            ).toHaveLength(2);
            expect(
              (res.body as ValidationFailureResponse).reasons[0]
                .discrepancyType,
            ).toBe('EXCESS');
            expect(
              (res.body as ValidationFailureResponse).reasons[1]
                .discrepancyType,
            ).toBe('SHORTAGE');
          });
      });
    });

    describe('Period boundaries', () => {
      it('should include movement on start checkpoint date in the period', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              {
                id: 1,
                date: '2024-01-01',
                label: 'On checkpoint',
                amount: 100,
              },
              { id: 2, date: '2024-01-15', label: 'In period', amount: 500 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
          })
          .expect(422)
          .expect((res) => {
            expect((res.body as ValidationFailureResponse).message).toBe(
              'Validation failed',
            );
            expect(
              (res.body as ValidationFailureResponse).reasons[0]
                .discrepancyType,
            ).toBe('EXCESS');
            expect(
              (res.body as ValidationFailureResponse).reasons[0].discrepancy,
            ).toBe(100);
          });
      });
    });
  });
});
