/** [M6] Ejemplos de respuesta de Swagger de scheduling-service (datos del seed de desarrollo). */

const VET_ID = '55555555-5555-5555-5555-555555555551';

export const APPOINTMENT_EXAMPLE = {
  id: 'b709563f-5c9b-46f2-b4fe-6fa833154c53',
  slotId: 'cccccccc-cccc-cccc-cccc-ccccccccccc2',
  petId: '33333333-3333-3333-3333-333333333332',
  clientId: '22222222-2222-2222-2222-222222222222',
  vetUserId: VET_ID,
  specialtyId: '44444444-4444-4444-4444-444444444441',
  startTime: '2026-12-03T13:30:00.000Z',
  endTime: '2026-12-03T14:00:00.000Z',
  status: 'booked',
  channel: 'web',
  createdBy: '55555555-5555-5555-5555-555555555552',
  cancelledAt: null,
};

export const APPOINTMENT_CANCELLED_EXAMPLE = {
  ...APPOINTMENT_EXAMPLE,
  status: 'cancelled',
  cancelledAt: '2026-12-02T05:15:45.555Z',
};

export const APPOINTMENT_COMPLETED_EXAMPLE = { ...APPOINTMENT_EXAMPLE, status: 'completed' };

export const APPOINTMENTS_PAGE_EXAMPLE = {
  data: [{ ...APPOINTMENT_EXAMPLE, rated: false }],
  meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
};

export const SCHEDULE_EXAMPLE = {
  id: 'd1590659-066c-4ed1-b789-ee810af8c6f8',
  vetUserId: VET_ID,
  dayOfWeek: 1,
  startTime: '09:00',
  endTime: '13:00',
};

export const BLOCK_EXAMPLE = {
  id: 'dddddddd-0000-0000-0000-000000000002',
  vetUserId: VET_ID,
  date: '2026-12-07',
  startTime: '14:00',
  endTime: '16:00',
  reason: 'training',
  notes: null,
  createdBy: '55555555-5555-5555-5555-555555555552',
  createdAt: '2026-12-02T05:11:41.077Z',
};

/** Crear o editar un bloqueo devuelve también las citas vigentes que quedan afectadas. */
export const BLOCK_WITH_APPOINTMENTS_EXAMPLE = {
  block: BLOCK_EXAMPLE,
  affectedAppointments: [APPOINTMENT_EXAMPLE],
};
