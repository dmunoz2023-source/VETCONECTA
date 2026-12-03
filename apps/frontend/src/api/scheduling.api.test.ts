import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../mocks/server';
import { fetchAppointments, updateAppointmentStatus } from './scheduling.api';

/** [N4] DEF-M1-002 (punto 3): estados en español en el panel, en inglés en la API. */
describe('scheduling.api - estados de cita', () => {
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
});
