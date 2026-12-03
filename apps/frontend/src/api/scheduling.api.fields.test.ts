import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../mocks/server';
import { fetchAppointments } from './scheduling.api';

/** [FIX-M1] GET /v1/scheduling/appointments responde con los campos de la entidad del backend. */
describe('scheduling.api - campos de GET /v1/scheduling/appointments', () => {
  it('pasa startTime, endTime y vetUserId a start, end y vetId', async () => {
    server.use(
      http.get('*/v1/scheduling/appointments', () =>
        HttpResponse.json({
          data: [
            {
              id: 'appt-1',
              slotId: null,
              petId: 'pet-1',
              clientId: 'client-1',
              vetUserId: 'vet-1',
              specialtyId: 'spec-1',
              startTime: '2026-12-03T12:00:00.000Z',
              endTime: '2026-12-03T12:30:00.000Z',
              status: 'confirmada',
            },
          ],
        }),
      ),
    );

    const [event] = await fetchAppointments();

    expect(event.start.toISOString()).toBe('2026-12-03T12:00:00.000Z');
    expect(event.end.toISOString()).toBe('2026-12-03T12:30:00.000Z');
    expect(event.vetId).toBe('vet-1');
    expect(event.specialtyId).toBe('spec-1');
    expect(event).not.toHaveProperty('startTime');
    expect(event).not.toHaveProperty('vetUserId');
  });

  it('deja texto (no undefined) en los campos que la API no envía y traduce el estado', async () => {
    server.use(
      http.get('*/v1/scheduling/appointments', () =>
        HttpResponse.json({
          data: [
            {
              id: 'appt-3',
              petId: 'pet-1',
              clientId: 'client-1',
              vetUserId: 'vet-1',
              specialtyId: 'spec-1',
              startTime: '2026-12-03T12:00:00.000Z',
              endTime: '2026-12-03T12:30:00.000Z',
              status: 'cancelled',
            },
          ],
        }),
      ),
    );

    const [event] = await fetchAppointments();

    expect(event.title).toBe('Cita');
    expect(event.patientName).toBe('');
    expect(event.clientName).toBe('');
    expect(event.vetName).toBe('');
    expect(event.phone).toBe('');
    expect(event.status).toBe('cancelada');
  });

  it('sigue aceptando start, end y vetId (mocks del panel)', async () => {
    server.use(
      http.get('*/v1/scheduling/appointments', () =>
        HttpResponse.json({
          data: [
            {
              id: 'appt-2',
              vetId: 'vet-2',
              specialtyId: 'spec-2',
              start: '2026-12-04T13:00:00.000Z',
              end: '2026-12-04T13:30:00.000Z',
              status: 'reservada',
            },
          ],
        }),
      ),
    );

    const [event] = await fetchAppointments();

    expect(event.start.toISOString()).toBe('2026-12-04T13:00:00.000Z');
    expect(event.vetId).toBe('vet-2');
  });
});
