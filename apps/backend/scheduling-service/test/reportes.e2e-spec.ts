import * as request from 'supertest';
import { TestContext, createTestApp } from './helpers/app';
import { resetDatabase, seedAppointment } from './helpers/db';
import {
  OWNER_1,
  PET_OWNER_1,
  SPECIALTY_CIRUGIA,
  SPECIALTY_CONSULTA,
  VET_A,
  VET_B,
  asAdmin,
  asOwner,
  asReception,
  asVet,
} from './helpers/fixtures';

/**
 * [L2] GET /v1/scheduling/appointments/summary de punta a punta: HTTP → guards → servicio →
 * PostgreSQL real. La tabla de casos está en test/README.md.
 */
describe('Resumen de citas para reportes [L2]', () => {
  let ctx: TestContext;

  const summary = (headers: Record<string, string>, query = '') =>
    request(ctx.app.getHttpServer())
      .get(`/v1/scheduling/appointments/summary${query}`)
      .set(headers);

  const counts = (total: number, booked = 0, completed = 0, cancelled = 0, noShow = 0) => ({
    total,
    booked,
    completed,
    cancelled,
    noShow,
  });

  type Status = Parameters<typeof seedAppointment>[1]['status'];

  /**
   * Instantes en UTC; a la derecha, el día en hora de Chile (UTC-3 en verano, UTC-4 en
   * invierno). Varios caen en UTC en un día o mes distinto al de la clínica.
   */
  const APPOINTMENTS: [string, Status, string, string][] = [
    ['2026-06-01T03:30:00Z', 'completed', VET_A, SPECIALTY_CONSULTA], // 31-05 23:30 (invierno)
    ['2026-11-01T02:30:00Z', 'completed', VET_A, SPECIALTY_CONSULTA], // 31-10 23:30
    ['2026-11-01T03:00:00Z', 'booked', VET_A, SPECIALTY_CONSULTA], // 01-11 00:00 (domingo)
    ['2026-11-23T13:00:00Z', 'confirmed', VET_A, SPECIALTY_CONSULTA], // 23-11 (lunes)
    ['2026-11-29T15:00:00Z', 'cancelled', VET_A, SPECIALTY_CIRUGIA], // 29-11 (domingo)
    ['2026-11-30T14:00:00Z', 'no_show', VET_B, SPECIALTY_CONSULTA], // 30-11 (lunes)
    ['2026-12-01T02:30:00Z', 'completed', VET_B, SPECIALTY_CIRUGIA], // 30-11 23:30
    ['2026-12-01T03:00:00Z', 'booked', VET_B, SPECIALTY_CONSULTA], // 01-12 00:00
  ];

  const seedAll = async () => {
    for (const [start, status, vetUserId, specialtyId] of APPOINTMENTS) {
      await seedAppointment(ctx.dataSource, {
        petId: PET_OWNER_1.id,
        clientId: OWNER_1.clientId,
        vetUserId,
        specialtyId,
        start: new Date(start),
        status,
      });
    }
  };

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  beforeEach(async () => {
    await resetDatabase(ctx.dataSource);
  });

  describe('con citas', () => {
    beforeEach(seedAll);

    it('los totales coinciden con la base y booked incluye las confirmadas', async () => {
      const res = await summary(asAdmin());

      expect(res.status).toBe(200);
      const rows: { status: string; total: number }[] = await ctx.dataSource.query(
        `SELECT status, count(*)::int AS total FROM scheduling.appointments GROUP BY status`,
      );
      const db = Object.fromEntries(rows.map((row) => [row.status, row.total]));
      expect(res.body.totals).toEqual(
        counts(8, db.booked + db.confirmed, db.completed, db.cancelled, db.no_show),
      );
      expect(res.body.totals).toEqual(counts(8, 3, 3, 1, 1));
    });

    it('detalle por especialidad, de la que tiene más citas a la que tiene menos', async () => {
      const res = await summary(asAdmin());

      expect(res.body.bySpecialty).toEqual([
        { specialtyId: SPECIALTY_CONSULTA, ...counts(6, 3, 2, 0, 1) },
        { specialtyId: SPECIALTY_CIRUGIA, ...counts(2, 0, 1, 1, 0) },
      ]);
    });

    it('por día (valor por defecto), con el día de la clínica y en orden', async () => {
      const res = await summary(asAdmin());

      expect(res.body.groupBy).toBe('day');
      expect(res.body.byPeriod.map((row) => [row.period, row.total])).toEqual([
        ['2026-05-31', 1],
        ['2026-10-31', 1],
        ['2026-11-01', 1],
        ['2026-11-23', 1],
        ['2026-11-29', 1],
        ['2026-11-30', 2],
        ['2026-12-01', 1],
      ]);
    });

    it('por semana: empieza el lunes', async () => {
      const res = await summary(asAdmin(), '?groupBy=week');

      expect(res.body.byPeriod.map((row) => [row.period, row.total])).toEqual([
        ['2026-05-25', 1],
        ['2026-10-26', 2],
        ['2026-11-23', 2],
        ['2026-11-30', 3],
      ]);
    });

    it('por mes: el mes lo define la hora de la clínica, no UTC', async () => {
      const res = await summary(asAdmin(), '?groupBy=month');

      expect(res.body.byPeriod).toEqual([
        { period: '2026-05-01', ...counts(1, 0, 1) },
        { period: '2026-10-01', ...counts(1, 0, 1) },
        { period: '2026-11-01', ...counts(5, 2, 1, 1, 1) },
        { period: '2026-12-01', ...counts(1, 1) },
      ]);
    });

    it('from y to son días de la clínica e incluyen ambos extremos', async () => {
      const res = await summary(asAdmin(), '?from=2026-11-01&to=2026-11-30&groupBy=month');

      // Quedan fuera el 31-10 23:30 y el 01-12 00:00; entra el 30-11 23:30.
      expect(res.body.totals).toEqual(counts(5, 2, 1, 1, 1));
      expect(res.body.byPeriod).toEqual([{ period: '2026-11-01', ...counts(5, 2, 1, 1, 1) }]);
    });

    it('un solo día', async () => {
      const res = await summary(asAdmin(), '?from=2026-11-30&to=2026-11-30');

      expect(res.body.totals).toEqual(counts(2, 0, 1, 0, 1));
    });

    it('filtra por veterinario, también combinado con las fechas', async () => {
      const onlyVet = await summary(asAdmin(), `?vetUserId=${VET_B}`);
      const withDates = await summary(asAdmin(), `?vetUserId=${VET_B}&from=2026-12-01`);

      expect(onlyVet.body.totals).toEqual(counts(3, 1, 1, 0, 1));
      expect(onlyVet.body.bySpecialty).toEqual([
        { specialtyId: SPECIALTY_CONSULTA, ...counts(2, 1, 0, 0, 1) },
        { specialtyId: SPECIALTY_CIRUGIA, ...counts(1, 0, 1) },
      ]);
      expect(withDates.body.totals).toEqual(counts(1, 1));
    });
  });

  it('sin citas: totales en cero y listas vacías', async () => {
    const res = await summary(asAdmin(), '?from=2026-01-01&to=2026-01-31');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ groupBy: 'day', totals: counts(0), byPeriod: [], bySpecialty: [] });
  });

  it.each([
    ['veterinario', asVet(VET_A)],
    ['recepción', asReception()],
    ['dueño', asOwner(OWNER_1)],
  ])('403 para el rol %s', async (_rol, headers) => {
    expect((await summary(headers)).status).toBe(403);
  });

  it('401 sin las cabeceras del Gateway', async () => {
    expect((await summary({})).status).toBe(401);
  });

  it.each([
    ['from con hora', '?from=2026-11-01T10:00:00Z'],
    ['una fecha que no existe', '?to=2026-02-30'],
    ['una fecha con otro formato', '?from=01-11-2026'],
    ['from posterior a to', '?from=2026-12-01&to=2026-11-30'],
    ['una agrupación desconocida', '?groupBy=year'],
    ['un vetUserId que no es UUID', '?vetUserId=abc'],
    ['un parámetro desconocido', '?status=booked'],
  ])('400 con %s', async (_caso, query) => {
    expect((await summary(asAdmin(), query)).status).toBe(400);
  });
});
