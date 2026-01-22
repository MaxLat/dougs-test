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
    // ==================== CAS DE SUCCÈS ====================

    describe('Cas de succès (200)', () => {
      it('Cas 1: Validation acceptée - cas basique', () => {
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

      it('Cas 2: Avec initialState', () => {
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

      it('Cas 14: Mouvements non couverts (avant/après les checkpoints)', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              {
                id: 1,
                date: '2023-12-15',
                label: 'Avant période',
                amount: 100,
              },
              { id: 2, date: '2024-01-15', label: 'Dans période', amount: 500 },
              {
                id: 3,
                date: '2024-03-15',
                label: 'Après période',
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

      it('Cas 20: Tolérance des arrondis flottants', () => {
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

      it('Cas 22: Mouvement exactement sur la date du checkpoint de fin', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-02-01', label: 'Vente exacte', amount: 500 },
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

      it('Cas 26: Montants négatifs (dépenses)', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Dépense', amount: -500 },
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

      it('Cas 27: Balance négative (découvert bancaire)', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              {
                id: 1,
                date: '2024-01-15',
                label: 'Grosse dépense',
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

      it('Cas 28: Période sans aucun mouvement (solde identique)', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-03-15', label: 'Hors période', amount: 100 },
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

      it('Cas 30: Très grands montants', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              {
                id: 1,
                date: '2024-01-15',
                label: 'Gros virement',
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

      it('Cas 31: Très petits montants (centimes)', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              {
                id: 1,
                date: '2024-01-15',
                label: 'Micro paiement',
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

      it('Cas 32: Checkpoints dans le désordre', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente', amount: 500 },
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

      it('Cas 33: Mouvements dans le désordre', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 2, date: '2024-01-20', label: 'Vente B', amount: 200 },
              { id: 1, date: '2024-01-15', label: 'Vente A', amount: 300 },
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

      it('Cas 35: Beaucoup de mouvements dans une période (stress test)', () => {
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

    // ==================== DONNÉES INSUFFISANTES/INVALIDES (400) ====================

    describe('Données insuffisantes ou invalides (400)', () => {
      it('Cas 3: Un seul checkpoint sans initialState', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente', amount: 500 },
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

      it('Cas 4: initialState après checkpoint', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente', amount: 500 },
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

      it('Cas 34: initialState avec même date que checkpoint', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente', amount: 500 },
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

    // ==================== VALIDATION DTO (400) ====================

    describe('Validation DTO (400)', () => {
      it('Cas 10: Mouvement vide', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [],
            balances: [{ date: '2024-01-01', balance: 1000 }],
          })
          .expect(400);
      });

      it('Cas 11: Montant zéro', () => {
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

      it('Cas 12: Label vide (espaces)', () => {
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

      it('Cas 13: Propriété non autorisée (forbidNonWhitelisted)', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente', amount: 500 },
            ],
            balances: [
              { date: '2024-01-01', balance: 1000 },
              { date: '2024-02-01', balance: 1500 },
            ],
            extraField: 'should fail',
          })
          .expect(400);
      });

      it('Cas 24: ID invalide (< 1)', () => {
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

      it('Cas 25: Date invalide', () => {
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

      it('Cas 39: Checkpoint sans balance', () => {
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

      it('Cas 40: Mouvement sans champ requis (label manquant)', () => {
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

    // ==================== ÉCARTS DE BALANCE (422) ====================

    describe('Écarts de balance (422)', () => {
      it('Cas 5: EXCESS détecté', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente', amount: 500 },
              { id: 2, date: '2024-01-20', label: 'Vente extra', amount: 100 },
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

      it('Cas 6: SHORTAGE détecté', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente', amount: 300 },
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

      it('Cas 29: Période sans mouvement mais avec écart de balance', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-03-15', label: 'Hors période', amount: 100 },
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

    // ==================== ANOMALIES STRUCTURELLES (422) ====================

    describe('Anomalies structurelles (422)', () => {
      it('Cas 7: IDs dupliqués', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente A', amount: 250 },
              { id: 1, date: '2024-01-20', label: 'Vente B', amount: 250 },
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

      it('Cas 8: Mouvements exactement dupliqués (même date, montant, label)', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente', amount: 500 },
              { id: 2, date: '2024-01-15', label: 'Vente', amount: 500 },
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

      it('Cas 9: Montants identiques avec EXCESS', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente A', amount: 300 },
              { id: 2, date: '2024-01-20', label: 'Vente B', amount: 300 },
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

      it('Cas 15: Anomalies structurelles SANS écart de balance (IDs dupliqués)', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente A', amount: 300 },
              { id: 1, date: '2024-01-20', label: 'Vente B', amount: 200 },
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

      it('Cas 16: Mouvements exacts dupliqués SANS écart', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente', amount: 250 },
              { id: 2, date: '2024-01-15', label: 'Vente', amount: 250 },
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

      it('Cas 19: SHORTAGE avec anomalies structurelles', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente', amount: 200 },
              { id: 1, date: '2024-01-20', label: 'Autre', amount: 100 },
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

      it("Cas 21: DUPLICATE_AMOUNT_DETECTED uniquement en cas d'EXCESS (pas en SHORTAGE)", () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente A', amount: 100 },
              { id: 2, date: '2024-01-20', label: 'Vente B', amount: 100 },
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
            ).toBe(false);
          });
      });

      it('Cas 36: Plusieurs groupes de DUPLICATE_AMOUNT_DETECTED', () => {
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

    // ==================== MULTI-PÉRIODES (422) ====================

    describe('Multi-périodes (422)', () => {
      it('Cas 17: Plusieurs périodes - une valide, une invalide', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente', amount: 500 },
              { id: 2, date: '2024-02-15', label: 'Vente', amount: 200 },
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

      it('Cas 18: Plusieurs périodes - toutes invalides', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              { id: 1, date: '2024-01-15', label: 'Vente', amount: 600 },
              { id: 2, date: '2024-02-15', label: 'Vente', amount: 100 },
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

    // ==================== CAS 23 MODIFIÉ (nouvelle logique) ====================

    describe('Bornes de période (nouvelle logique)', () => {
      it('Cas 23: Mouvement sur la date du checkpoint de début (inclus dans la période)', () => {
        return request(app.getHttpServer())
          .post('/movements/validation')
          .send({
            movements: [
              {
                id: 1,
                date: '2024-01-01',
                label: 'Sur checkpoint',
                amount: 100,
              },
              { id: 2, date: '2024-01-15', label: 'Dans période', amount: 500 },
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
