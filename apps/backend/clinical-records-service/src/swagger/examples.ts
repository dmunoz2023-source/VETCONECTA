/** [M6] Ejemplos de respuesta de Swagger de clinical-records-service (datos del seed de desarrollo). */

const PET_ID = 'e1d5c29d-dd98-48ca-a74a-b4eb8608d021';
const VET_ID = '55555555-5555-5555-5555-555555555551';

export const CONSULTATION_EXAMPLE = {
  id: '7ab1d0d7-5f12-411a-beda-7dbe9acb9159',
  petId: PET_ID,
  veterinarianId: VET_ID,
  type: 'consultation',
  date: '2026-12-02T05:15:27.920Z',
  weightKg: 4.2,
  temperatureC: null,
  reason: null,
  diagnosis: 'Sano',
  notes: 'Control general sin novedades',
  nextCheckup: '2027-01-15',
  vaccinationDetails: null,
};

export const VACCINE_EXAMPLE = {
  id: 'f7a8654d-bee2-4d14-b25f-24df5b9b17e7',
  petId: PET_ID,
  veterinarianId: VET_ID,
  type: 'vaccine',
  date: '2026-12-02T05:15:28.155Z',
  weightKg: 4.3,
  temperatureC: null,
  reason: null,
  diagnosis: null,
  notes: 'Sin reacciones',
  nextCheckup: null,
  vaccinationDetails: {
    id: '6b28c86e-e1a4-4be9-b22f-91e5439ce05f',
    vaccine: 'Triple felina',
    laboratory: null,
    batch: 'L-123',
    boosterDate: '2027-12-01',
  },
};

export const CARNET_EXAMPLE = [VACCINE_EXAMPLE, CONSULTATION_EXAMPLE];

export const HISTORY_EXAMPLE = {
  data: [VACCINE_EXAMPLE, CONSULTATION_EXAMPLE],
  meta: { total: 2, page: 1, limit: 10, totalPages: 1 },
};
