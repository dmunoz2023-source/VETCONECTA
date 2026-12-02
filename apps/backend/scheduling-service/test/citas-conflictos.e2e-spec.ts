import * as request from 'supertest';
import { TestContext, createTestApp } from './helpers/app';
import {
  countActiveAppointments,
  countAllActive,
  insertBookedAppointment,
  resetDatabase,
  seedBlock,
  seedShift,
  seedWeek,
} from './helpers/db';
import {
  OWNER_1,
  OWNER_2,
  PET_OWNER_1,
  PET_OWNER_2,
  SPECIALTY_CIRUGIA,
  SPECIALTY_CONSULTA,
  SPECIALTY_CONTROL,
  VET_A,
  VET_B,
  asOwner,
  asReception,
  catalogVet,
  citaBody,
  clinicAt,
  clinicDay,
  withOffset,
  RECEPTION_USER_ID,
} from './helpers/fixtures';
import { formatClinicDateTime } from '../src/modules/schedules/utils/clinic-time';

/**
 * [J2] Casos borde de la reserva de citas (BR-5). Cada caso documenta su
 * resultado esperado; la tabla completa esta en test/README.md.
 */
describe('Conflictos de horario en citas [J2]', () => {
  let ctx: TestContext;

  const book = (headers: Record<string, string>, body: ReturnType<typeof citaBody>) =>
    request(ctx.app.getHttpServer()).post('/v1/scheduling/appointments').set(headers).send(body);

  const cancel = (headers: Record<string, string>, appointmentId: string) =>
    request(ctx.app.getHttpServer()).patch(`/v1/scheduling/appointments/${appointmentId}/cancel`).set(headers);

  const bodyFor = (
    petId: string,
    vetUserId: string,
    start: Date | string,
    specialtyId = SPECIALTY_CONSULTA,
  ) =>
    citaBody({
      petId,
      vetUserId,
      specialtyId,
      startTime: typeof start === 'string' ? start : start.toISOString(),
    });

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  beforeEach(async () => {
    await resetDatabase(ctx.dataSource);
    ctx.pets.add(PET_OWNER_1);
    ctx.pets.add(PET_OWNER_2);
    ctx.reminders.scheduled.length = 0;
    ctx.reminders.cancelled.length = 0;
    // Ambos veterinarios atienden todos los dias de 09:00 a 20:00 (hora de la clinica).
    ctx.catalog.unavailable = false;
    for (const vetUserId of [VET_A, VET_B]) {
      ctx.catalog.add(catalogVet(vetUserId));
      await seedWeek(ctx.dataSource, vetUserId, '09:00', '20:00');
    }
  });

  describe('auditoría [K4]', () => {
    const audit = (headers: Record<string, string>, query = '') =>
      request(ctx.app.getHttpServer()).get(`/v1/scheduling/audit${query}`).set(headers);
    const asAdmin = { 'X-User-Id': RECEPTION_USER_ID, 'X-User-Role': 'admin' };

    it('reservar y cancelar dejan usuario, rol, IP y fecha; solo admin lo consulta (BR-9)', async () => {
      const created = await book(asReception(), bodyFor(PET_OWNER_1.id, VET_A, clinicAt(5, '10:00')))
        .set('X-Forwarded-For', '200.1.2.3')
        .expect(201);
      await cancel(asReception(), created.body.id ?? created.body.data?.id).expect(200);

      const { body } = await audit(asAdmin).expect(200);
      expect(body.meta.total).toBe(2);
      expect(body.data.map((row: { action: string }) => row.action)).toEqual([
        'appointment.cancelled',
        'appointment.created',
      ]);
      expect(body.data[1]).toMatchObject({
        actorUserId: RECEPTION_USER_ID,
        actorRole: 'reception',
        entity: 'appointment',
        ip: '200.1.2.3',
      });
      expect(body.data[1].createdAt).toEqual(expect.any(String));

      const filtered = await audit(asAdmin, '?action=appointment.created').expect(200);
      expect(filtered.body.meta.total).toBe(1);
    });

    it('otros roles reciben 403 y no hay rutas para modificar', async () => {
      await audit(asReception()).expect(403);
      await request(ctx.app.getHttpServer()).delete('/v1/scheduling/audit').set(asAdmin).expect(404);
    });
  });

  describe('disponibilidad publicada [FIX-G2]', () => {
    it('una hora que ofrece GET /availability se puede reservar, sin filas en availability_slots', async () => {
      const date = clinicDay(3);
      const availability = () =>
        request(ctx.app.getHttpServer())
          .get(`/v1/scheduling/availability?vetId=${VET_A}&specialtyId=${SPECIALTY_CONSULTA}&from=${date}&to=${date}`)
          .set(asReception());
      const offered = await availability();
      expect(offered.status).toBe(200);
      const { startTime } = offered.body[0];

      const first = await book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, VET_A, startTime));
      const second = await book(asOwner(OWNER_2), bodyFor(PET_OWNER_2.id, VET_A, startTime));

      expect(first.status).toBe(201);
      expect(first.body.slotId).toBeNull();
      expect(second.status).toBe(409);
      expect((await availability()).body).toHaveLength(offered.body.length - 1);
    });

    it('si el catalogo no responde: 503 y no se crea ninguna cita', async () => {
      ctx.catalog.unavailable = true;

      const response = await book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, VET_A, clinicAt(3, '13:00')));

      expect(response.status).toBe(503);
      expect(await countAllActive(ctx.dataSource, VET_A)).toBe(0);
    });

    it('veterinario inactivo en el catalogo: 404', async () => {
      ctx.catalog.add({ ...catalogVet(VET_A), active: false });

      const response = await book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, VET_A, clinicAt(3, '13:00')));

      expect(response.status).toBe(404);
    });
  });

  describe('misma hora', () => {
    it('mismo veterinario: la segunda reserva recibe 409 y solo queda una cita activa', async () => {
      const start = clinicAt(3, '13:00');

      const first = await book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, VET_A, start));
      const second = await book(asOwner(OWNER_2), bodyFor(PET_OWNER_2.id, VET_A, start));

      expect(first.status).toBe(201);
      expect(second.status).toBe(409);
      expect(second.body.message).toBe('Horario ya reservado');
      expect(await countActiveAppointments(ctx.dataSource, VET_A, start)).toBe(1);
    });

    it('otro veterinario: las dos reservas se aceptan', async () => {
      const start = clinicAt(3, '13:00');

      const withA = await book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, VET_A, start));
      const withB = await book(asOwner(OWNER_2), bodyFor(PET_OWNER_2.id, VET_B, start));

      expect(withA.status).toBe(201);
      expect(withB.status).toBe(201);
    });
  });

  describe('cita cancelada', () => {
    it('el horario queda libre: otra persona puede reservarlo y la cancelada se conserva', async () => {
      const start = clinicAt(3, '14:00');

      const first = await book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, VET_A, start));
      expect(first.status).toBe(201);

      const cancelled = await cancel(asOwner(OWNER_1), first.body.id);
      expect(cancelled.status).toBe(200);
      expect(cancelled.body.status).toBe('cancelled');
      expect(ctx.reminders.cancelled).toContain(first.body.id);

      const second = await book(asOwner(OWNER_2), bodyFor(PET_OWNER_2.id, VET_A, start));
      expect(second.status).toBe(201);
      expect(second.body.id).not.toBe(first.body.id);

      const rows = await ctx.dataSource.query(
        'SELECT status FROM scheduling.appointments ORDER BY status',
      );
      expect(rows.map((row: { status: string }) => row.status)).toEqual(['booked', 'cancelled']);
    });
  });

  describe('hora no reservable', () => {
    it('hora pasada: 400', async () => {
      const past = clinicAt(-1, '13:00');

      const response = await book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, VET_A, past));

      expect(response.status).toBe(400);
      expect(await countActiveAppointments(ctx.dataSource, VET_A, past)).toBe(0);
    });

    it('fuera del horario del veterinario: 404', async () => {
      const start = clinicAt(3, '13:00');

      const sinTurno = await book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, VET_A, clinicAt(3, '08:00')));
      const aMitadDeBloque = await book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, VET_A, clinicAt(3, '13:15')));
      const otraEspecialidad = await book(
        asOwner(OWNER_1),
        bodyFor(PET_OWNER_1.id, VET_A, start, 'dddddddd-0000-4000-8000-000000000099'),
      );

      expect(sinTurno.status).toBe(404);
      expect(aMitadDeBloque.status).toBe(404);
      expect(otraEspecialidad.status).toBe(404);
      expect(await countAllActive(ctx.dataSource, VET_A)).toBe(0);
    });

    it.each([
      ['de día completo', null, null],
      ['de algunas horas', '14:45', '16:00'],
    ])('sobre un bloqueo %s: 404', async (_tipo, from, to) => {
      const start = clinicAt(3, '15:00');
      await seedBlock(ctx.dataSource, VET_A, clinicDay(3), from, to);

      const response = await book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, VET_A, start));

      expect(response.status).toBe(404);
      expect(await countActiveAppointments(ctx.dataSource, VET_A, start)).toBe(0);
    });
  });

  describe('validaciones de entrada', () => {
    it('sin zona horaria: 400', async () => {
      const response = await book(asOwner(OWNER_1), {
        ...bodyFor(PET_OWNER_1.id, VET_A, clinicAt(3, '13:00')),
        startTime: '2030-01-01T10:00:00',
      });

      expect(response.status).toBe(400);
    });

    it('recepcion reserva para cualquier mascota; un dueño no puede reservar para la de otro (403)', async () => {
      const start = clinicAt(3, '16:00');

      const ajena = await book(asOwner(OWNER_1), bodyFor(PET_OWNER_2.id, VET_A, start));
      const porRecepcion = await book(asReception(), bodyFor(PET_OWNER_2.id, VET_A, start));

      expect(ajena.status).toBe(403);
      expect(porRecepcion.status).toBe(201);
    });
  });

  describe('reservas simultaneas', () => {
    it('20 reservas al mismo bloque con Promise.all: solo una gana y el resto recibe 409', async () => {
      const start = clinicAt(4, '13:00');

      const responses = await Promise.all(
        Array.from({ length: 20 }, (_, index) =>
          index % 2 === 0
            ? book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, VET_A, start))
            : book(asOwner(OWNER_2), bodyFor(PET_OWNER_2.id, VET_A, start)),
        ),
      );

      const statuses = responses.map((response) => response.status);
      expect(statuses.filter((status) => status === 201)).toHaveLength(1);
      expect(statuses.filter((status) => status === 409)).toHaveLength(19);
      expect(await countActiveAppointments(ctx.dataSource, VET_A, start)).toBe(1);

      const audited = await ctx.dataSource.query(
        "SELECT count(*)::int AS total FROM scheduling.audit_log WHERE action = 'appointment.created'",
      );
      expect(audited[0].total).toBe(1);
      expect(ctx.reminders.scheduled).toHaveLength(1);
    });

    it('repetido en 5 bloques distintos: nunca quedan dos citas activas en el mismo bloque', async () => {
      const starts = ['13:00', '14:00', '15:00', '16:00', '17:00'].map((time) => clinicAt(4, time));

      const responses = await Promise.all(
        starts.flatMap((start) =>
          Array.from({ length: 8 }, () => book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, VET_A, start))),
        ),
      );

      expect(responses.filter((response) => response.status === 201)).toHaveLength(5);
      expect(responses.filter((response) => response.status === 409)).toHaveLength(35);
      for (const start of starts) {
        expect(await countActiveAppointments(ctx.dataSource, VET_A, start)).toBe(1);
      }
    });

    it('mismo horario con dos veterinarios a la vez: gana una reserva por cada veterinario', async () => {
      const start = clinicAt(4, '18:00');

      const responses = await Promise.all(
        [VET_A, VET_B, VET_A, VET_B, VET_A, VET_B].map((vet) =>
          book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, vet, start)),
        ),
      );

      expect(responses.filter((response) => response.status === 201)).toHaveLength(2);
      expect(responses.filter((response) => response.status === 409)).toHaveLength(4);
      expect(await countActiveAppointments(ctx.dataSource, VET_A, start)).toBe(1);
      expect(await countActiveAppointments(ctx.dataSource, VET_B, start)).toBe(1);
    });

    it('cancelaciones simultaneas de la misma cita: una recibe 200 y las demas 409', async () => {
      const start = clinicAt(4, '19:00');
      const created = await book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, VET_A, start));
      expect(created.status).toBe(201);

      const responses = await Promise.all(
        Array.from({ length: 5 }, () => cancel(asOwner(OWNER_1), created.body.id)),
      );

      expect(responses.filter((response) => response.status === 200)).toHaveLength(1);
      expect(responses.filter((response) => response.status === 409)).toHaveLength(4);
      expect(await countAllActive(ctx.dataSource, VET_A)).toBe(0);
    });
  });

  describe('solapamiento parcial (bloques de distinta duracion)', () => {
    // Desde las 09:00, cada especialidad divide el turno con su propia duracion.
    const larga = clinicAt(5, '13:00'); // cirugia: 13:00-14:00, 60 min
    const cortaDentro = clinicAt(5, '13:30'); // consulta: 13:30-14:00, 30 min
    const controlAntes = clinicAt(5, '12:45'); // control: 12:45-13:30, 45 min
    const contiguo = clinicAt(5, '14:00'); // consulta: 14:00-14:30, empieza cuando termina la larga
    const LARGA = SPECIALTY_CIRUGIA;
    const CORTA = SPECIALTY_CONSULTA;

    const reservar = (vet: string, start: Date, specialtyId: string) =>
      book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, vet, start, specialtyId));

    it('un bloque corto dentro de una cita larga ya reservada: 409', async () => {
      expect((await reservar(VET_A, larga, LARGA)).status).toBe(201);

      const response = await reservar(VET_A, cortaDentro, CORTA);

      expect(response.status).toBe(409);
      expect(await countAllActive(ctx.dataSource, VET_A)).toBe(1);
    });

    it('en orden inverso (primero el corto, luego el largo que lo contiene): 409', async () => {
      expect((await reservar(VET_A, cortaDentro, CORTA)).status).toBe(201);

      const response = await reservar(VET_A, larga, LARGA);

      expect(response.status).toBe(409);
      expect(await countAllActive(ctx.dataSource, VET_A)).toBe(1);
    });

    it('un bloque que empieza antes y termina dentro de la cita reservada: 409', async () => {
      expect((await reservar(VET_A, larga, LARGA)).status).toBe(201);

      const response = await reservar(VET_A, controlAntes, SPECIALTY_CONTROL);

      expect(response.status).toBe(409);
    });

    it('un bloque que empieza justo cuando termina la cita reservada no es conflicto: 201', async () => {
      expect((await reservar(VET_A, larga, LARGA)).status).toBe(201);

      const response = await reservar(VET_A, contiguo, CORTA);

      expect(response.status).toBe(201);
      expect(await countAllActive(ctx.dataSource, VET_A)).toBe(2);
    });

    it('el solapamiento solo cuenta dentro del mismo veterinario: otro veterinario puede reservar: 201', async () => {
      expect((await reservar(VET_A, larga, LARGA)).status).toBe(201);

      const response = await reservar(VET_B, cortaDentro, CORTA);

      expect(response.status).toBe(201);
    });

    it('reservas simultaneas que se solapan sin empezar a la misma hora: solo una gana', async () => {
      const responses = await Promise.all(
        Array.from({ length: 6 }, (_, index) =>
          index % 2 === 0
            ? reservar(VET_A, larga, LARGA)
            : reservar(VET_A, cortaDentro, CORTA),
        ),
      );

      expect(responses.filter((response) => response.status === 201)).toHaveLength(1);
      expect(responses.filter((response) => response.status === 409)).toHaveLength(5);
      expect(await countAllActive(ctx.dataSource, VET_A)).toBe(1);
    });
  });

  describe('cambio de dia a medianoche y zona horaria', () => {
    // En Chile estas horas de la noche ya son el dia siguiente en UTC.
    const antesDeMedianoche = clinicAt(6, '23:00');
    const alaMedianoche = clinicAt(7, '00:00');
    const despuesDeMedianoche = clinicAt(7, '00:30');
    /** El mismo instante, escrito con el desfase de la clinica (-03:00 o -04:00 segun la epoca). */
    const local = (date: Date) => formatClinicDateTime(date);

    beforeEach(async () => {
      await ctx.dataSource.query('TRUNCATE scheduling.vet_schedules');
      await seedShift(ctx.dataSource, VET_A, clinicDay(6), '22:00', '23:30');
      await seedShift(ctx.dataSource, VET_A, clinicDay(7), '00:00', '01:30');
    });

    it('una hora de la noche usa el turno del dia local y se guarda como el instante UTC correcto', async () => {
      expect(antesDeMedianoche.toISOString().slice(0, 10)).toBe(clinicDay(7));

      const response = await book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, VET_A, local(antesDeMedianoche)));

      expect(response.status).toBe(201);
      const rows = await ctx.dataSource.query('SELECT start_time FROM scheduling.appointments');
      expect(new Date(rows[0].start_time).toISOString()).toBe(antesDeMedianoche.toISOString());
    });

    it('el mismo instante escrito en UTC o en +09:00 es el mismo horario: 409', async () => {
      const first = await book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, VET_A, local(antesDeMedianoche)));
      expect(first.status).toBe(201);

      const enUtc = await book(asOwner(OWNER_2), bodyFor(PET_OWNER_2.id, VET_A, withOffset(antesDeMedianoche, 0)));
      const enTokio = await book(asOwner(OWNER_2), bodyFor(PET_OWNER_2.id, VET_A, withOffset(antesDeMedianoche, 9)));

      expect(enUtc.status).toBe(409);
      expect(enTokio.status).toBe(409);
      expect(await countAllActive(ctx.dataSource, VET_A)).toBe(1);
    });

    describe('con una cita que cruza la medianoche (23:30 a 00:30)', () => {
      beforeEach(async () => {
        await insertBookedAppointment(
          ctx.dataSource,
          VET_A,
          SPECIALTY_CIRUGIA,
          clinicAt(6, '23:30'),
          despuesDeMedianoche,
        );
      });

      it('un bloque que empieza a las 00:00 se solapa: 409', async () => {
        const response = await book(asOwner(OWNER_2), bodyFor(PET_OWNER_2.id, VET_A, local(alaMedianoche)));

        expect(response.status).toBe(409);
      });

      it('un bloque que empieza a las 00:30, justo cuando termina: 201', async () => {
        const response = await book(asOwner(OWNER_2), bodyFor(PET_OWNER_2.id, VET_A, local(despuesDeMedianoche)));

        expect(response.status).toBe(201);
      });
    });

    it('la misma hora de reloj en otra zona es otro instante: 404', async () => {
      // "23:00" con +00:00 cae a media tarde en Chile, cuando en estos dias no hay turno.
      const mismaHoraDeRelojEnUtc = local(antesDeMedianoche).slice(0, 19) + '+00:00';

      const response = await book(asOwner(OWNER_1), bodyFor(PET_OWNER_1.id, VET_A, mismaHoraDeRelojEnUtc));

      expect(response.status).toBe(404);
    });
  });
});
