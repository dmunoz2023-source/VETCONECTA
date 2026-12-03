/** [M6] Ejemplos de respuesta de Swagger de clients-pets-service (datos del seed de desarrollo). */

export const CLIENT_EXAMPLE = {
  id: '22222222-2222-2222-2222-222222222222',
  userId: '55555555-5555-5555-5555-555555555553',
  rut: '12.345.678-9',
  firstName: 'Owner',
  lastName: 'One',
  email: 'dueno1@vetconecta.cl',
  phone: '+56911111111',
  address: 'Av. Alemania 1234',
  district: 'Temuco',
  active: true,
};

export const PET_EXAMPLE = {
  id: '33333333-3333-3333-3333-333333333332',
  clientId: '22222222-2222-2222-2222-222222222222',
  name: 'Luna',
  species: 'dog',
  breed: 'Poodle',
  sex: 'female',
  birthDate: '2021-08-20',
  color: 'Blanco',
  microchip: null,
  photoUrl: null,
  active: true,
  age: { years: 5, months: 3, displayAge: '5 años y 3 meses' },
};

export const CLIENTS_PAGE_EXAMPLE = {
  data: [CLIENT_EXAMPLE],
  meta: { total: 5, page: 1, limit: 10, totalPages: 1 },
};

export const CLIENT_DETAIL_EXAMPLE = { ...CLIENT_EXAMPLE, pets: [PET_EXAMPLE] };

export const PET_DEACTIVATED_EXAMPLE = {
  message: 'La mascota con ID 33333333-3333-3333-3333-333333333332 ha sido dada de baja lógicamente.',
};
