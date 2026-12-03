import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../mocks/server';
import {
  SlotTakenError,
  createPhoneBooking,
  fetchAppointments,
  fetchAvailability,
  updateAppointmentStatus,
} from './scheduling.api';

/** [N4] DEF-M1-002 (punto 3): estados en español en el panel, en inglés en la API. */
describe('scheduling.api - estados de cita y contratos reales', () => {
  it.each([
    ['realizada', 'completed'],
    ['no_asistio', 'no_show'],
  ] as const)('PATCH /status envía «%s» como "%s"', async (status, expected) => {
    let body: unknown;
    server.use(
      http.patch('*/v1/scheduling/appointments/:id/status', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({});
      }),
    );

    await updateAppointmentStatus('appt-1', status);

    expect(body).toEqual({ status: expected });
  });

  it('GET traduce al español los estados que llegan en inglés', async () => {
    const event = (id: string, status: string) => ({
      id,
      title: 'Control',
      patientName: 'Firulais',
      clientName: 'Ana Pérez',
      phone: '',
      vetId: 'vet-1',
      vetName: 'Dr. Silva',
      specialtyId: 'esp-1',
      specialtyName: 'Medicina general',
      start: '2026-12-10T13:00:00.000Z',
      end: '2026-12-10T13:30:00.000Z',
      status,
    });
    server.use(
      http.get('*/v1/scheduling/appointments', () =>
        HttpResponse.json({
          data: [event('a', 'booked'), event('b', 'no_show'), event('c', 'cancelled'), event('d', 'bloqueado')],
        }),
      ),
    );

    const events = await fetchAppointments();

    expect(events.map((e) => e.status)).toEqual(['reservada', 'no_asistio', 'cancelada', 'bloqueado']);
    expect(events[0].start).toBeInstanceOf(Date);
  });

  it('GET /v1/scheduling/availability consulta los bloques libres con los parámetros esperados', async () => {
    let capturedUrl = '';
    server.use(
      http.get('*/v1/scheduling/availability', ({ request }) => {
        capturedUrl = request.url;
        return HttpResponse.json([
          { startTime: '2026-12-10T09:00:00-03:00', endTime: '2026-12-10T09:30:00-03:00' },
        ]);
      }),
    );

    const blocks = await fetchAvailability({
      vetId: 'vet-1',
      specialtyId: 'esp-1',
      from: '2026-12-10',
      to: '2026-12-10',
    });

    const params = new URL(capturedUrl).searchParams;
    expect(params.get('vetId')).toBe('vet-1');
    expect(params.get('specialtyId')).toBe('esp-1');
    expect(blocks).toHaveLength(1);
    expect(blocks[0].startTime).toBe('2026-12-10T09:00:00-03:00');
  });

  it('POST /v1/scheduling/appointments acepta la respuesta directa de la API y normaliza campos', async () => {
    let sentBody: unknown;
    server.use(
      http.post('*/v1/scheduling/appointments', async ({ request }) => {
        sentBody = await request.json();
        return HttpResponse.json(
          {
            id: 'apt-real-1',
            petId: 'pet-1',
            clientId: 'client-1',
            vetUserId: 'vet-1',
            specialtyId: 'esp-1',
            startTime: '2026-12-10T09:00:00-03:00',
            endTime: '2026-12-10T09:30:00-03:00',
            status: 'booked',
          },
          { status: 201 },
        );
      }),
    );

    const created = await createPhoneBooking({
      petId: 'pet-1',
      vetUserId: 'vet-1',
      specialtyId: 'esp-1',
      startTime: '2026-12-10T09:00:00-03:00',
    });

    expect(sentBody).toEqual({
      petId: 'pet-1',
      vetUserId: 'vet-1',
      specialtyId: 'esp-1',
      startTime: '2026-12-10T09:00:00-03:00',
    });
    expect(created.id).toBe('apt-real-1');
    expect(created.vetId).toBe('vet-1');
    expect(created.status).toBe('reservada');
    expect(created.start).toBeInstanceOf(Date);
  });

  it('POST /v1/scheduling/appointments lanza SlotTakenError ante HTTP 409', async () => {
    server.use(
      http.post('*/v1/scheduling/appointments', () =>
        HttpResponse.json(
          { statusCode: 409, error: 'SLOT_ALREADY_TAKEN', message: 'Horario ya reservado' },
          { status: 409 },
        ),
      ),
    );

    await expect(
      createPhoneBooking({
        petId: 'pet-1',
        vetUserId: 'vet-1',
        specialtyId: 'esp-1',
        startTime: '2026-12-10T09:00:00-03:00',
      }),
    ).rejects.toBeInstanceOf(SlotTakenError);
  });
});
