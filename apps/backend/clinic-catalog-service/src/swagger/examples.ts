/** [M6] Ejemplos de respuesta de Swagger de clinic-catalog-service (datos del seed de desarrollo). */

export const SPECIALTY_EXAMPLE = {
  id: '44444444-4444-4444-4444-444444444441',
  name: 'General Medicine',
  durationMinutes: 30,
  active: true,
};

export const VET_SPECIALTIES_EXAMPLE = [
  SPECIALTY_EXAMPLE,
  { id: '44444444-4444-4444-4444-444444444442', name: 'Vaccination', durationMinutes: 15, active: true },
];
