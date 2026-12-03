import { http, HttpResponse } from 'msw';

export type StaffRole = 'vet' | 'reception' | 'admin' | 'owner';

export function createMockJwt(role: StaffRole, sub = '55555555-5555-5555-5555-555555555551'): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      sub,
      email: `${role}@vetconecta.cl`,
      role,
      exp: Math.floor(Date.now() / 1000) + 3600,
    })
  );
  return `${header}.${payload}.mock-signature`;
}

function todayAt(hour: number, minute: number): string {
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

export const mockAppointments = [
  {
    id: 'apt-001',
    slotId: 's1',
    petId: 'pet-uuid-001',
    clientId: '22222222-2222-2222-2222-222222222222',
    title: 'Consulta General - Perlita',
    patientName: 'Perlita',
    clientName: 'María González',
    phone: '+56 9 8765 4321',
    vetId: 'v1',
    vetName: 'Ricardo Silva',
    specialtyId: 'esp1',
    specialtyName: 'Medicina General',
    start: todayAt(9, 0),
    end: todayAt(9, 30),
    status: 'confirmada',
  },
  {
    id: 'apt-002',
    slotId: 's2',
    petId: 'pet-uuid-002',
    clientId: '22222222-2222-2222-2222-222222222223',
    title: 'Control Vacuna - Simba',
    patientName: 'Simba',
    clientName: 'Carlos Muñoz',
    phone: '+56 9 1234 5678',
    vetId: 'v2',
    vetName: 'Elena Rostova',
    specialtyId: 'esp2',
    specialtyName: 'Inmunología',
    start: todayAt(10, 30),
    end: todayAt(11, 0),
    status: 'reservada',
  },
];

/** [FIX-N4] Catálogo con los mismos ids que usan las citas de prueba (vetId, specialtyId). */
export const mockVets = [
  { userId: 'v1', firstName: 'Ricardo', lastName: 'Silva', professionalLicense: 'MV-0001', photoUrl: null, active: true },
  { userId: 'v2', firstName: 'Elena', lastName: 'Rostova', professionalLicense: 'MV-0002', photoUrl: null, active: true },
];

export const mockSpecialties = [
  { id: 'esp1', name: 'Medicina General', durationMinutes: 30, active: true },
  { id: 'esp2', name: 'Inmunología', durationMinutes: 15, active: true },
];

const mockClients = [
  {
    id: '22222222-2222-2222-2222-222222222222',
    rut: '12.345.678-9',
    firstName: 'María',
    lastName: 'González',
    email: 'maria@vetconecta.cl',
    phone: '+56 9 8765 4321',
    address: 'Av. Alemania 123',
    district: 'Temuco',
    active: true,
    pets: [
      {
        id: 'pet-uuid-001',
        name: 'Polo',
        species: 'dog',
        breed: 'Mestizo',
        sex: 'male',
        birthDate: '2023-05-10',
        color: 'Café',
        microchip: null,
        photoUrl: null,
        active: true,
        age: { years: 3, months: 6, displayAge: '3 años' },
        clientId: '22222222-2222-2222-2222-222222222222',
      },
    ],
  },
];

export const handlers = [
  // Catálogo
  http.get('*/v1/catalog/vets', ({ request }) => {
    const url = new URL(request.url);
    const specialtyId = url.searchParams.get('specialtyId');
    if (specialtyId === 'esp2') {
      return HttpResponse.json(mockVets.filter((vet) => vet.userId === 'v2'));
    }
    return HttpResponse.json(mockVets);
  }),
  http.get('*/v1/catalog/specialties', () => HttpResponse.json(mockSpecialties)),

  // Auth
  http.post('*/v1/auth/login', async ({ request }) => {
    const body = (await request.json()) as {
      identifier?: string;
      email?: string;
      password?: string;
    };
    const userIdentifier = body.identifier ?? body.email ?? '';

    if (userIdentifier === 'error@vetconecta.cl') {
      return HttpResponse.json(
        { statusCode: 401, message: 'Credenciales inválidas' },
        { status: 401 }
      );
    }

    const role: StaffRole = userIdentifier.includes('owner')
      ? 'owner'
      : userIdentifier.includes('reception')
        ? 'reception'
        : 'vet';

    return HttpResponse.json({
      accessToken: createMockJwt(role),
      user: {
        id: '55555555-5555-5555-5555-555555555551',
        email: userIdentifier || 'vet@vetconecta.cl',
        role,
      },
    });
  }),

  // Pets
  http.get('*/v1/pets', () => {
    return HttpResponse.json(mockClients[0].pets);
  }),

  http.get('*/v1/pets/:id', ({ params }) => {
    const pet = mockClients.flatMap((c) => c.pets).find((p) => p.id === params.id);
    if (!pet) return HttpResponse.json({ message: 'Mascota no encontrada' }, { status: 404 });
    return HttpResponse.json(pet);
  }),

  http.post('*/v1/pets', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({ id: 'pet-uuid-new', ...body }, { status: 201 });
  }),

  // Clients
  http.get('*/v1/clients', ({ request }) => {
    const url = new URL(request.url);
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const filtered = mockClients.filter(
      (c) =>
        !q ||
        `${c.firstName} ${c.lastName}`.toLowerCase().includes(q) ||
        c.rut.toLowerCase().includes(q),
    );
    return HttpResponse.json({
      data: filtered.map((client) => ({
        id: client.id,
        rut: client.rut,
        firstName: client.firstName,
        lastName: client.lastName,
        email: client.email,
        phone: client.phone,
        address: client.address,
        district: client.district,
        active: client.active,
      })),
      meta: { total: filtered.length, page: 1, limit: 10 },
    });
  }),

  http.get('*/v1/clients/:id', ({ params }) => {
    const client = mockClients.find((c) => c.id === params.id);
    if (!client) return HttpResponse.json({ message: 'Cliente no encontrado' }, { status: 404 });
    return HttpResponse.json(client);
  }),

  // Scheduling / Appointments
  http.get('*/v1/scheduling/appointments', () => {
    return HttpResponse.json({ data: mockAppointments });
  }),

  http.get('*/v1/scheduling/availability', ({ request }) => {
    const url = new URL(request.url);
    const from = url.searchParams.get('from') ?? '2026-12-03';
    return HttpResponse.json([
      { startTime: `${from}T09:00:00-03:00`, endTime: `${from}T09:30:00-03:00` },
      { startTime: `${from}T12:00:00-03:00`, endTime: `${from}T12:30:00-03:00` },
    ]);
  }),

  http.get('*/v1/scheduling/vets/:vetId/blocks', () => {
    return HttpResponse.json([]);
  }),

  http.post('*/v1/scheduling/appointments', async ({ request }) => {
    const body = (await request.json()) as {
      petId?: string;
      vetUserId?: string;
      specialtyId?: string;
      startTime?: string;
    };
    const startMs = body.startTime ? new Date(body.startTime).getTime() : Date.now();
    const endTime = new Date(startMs + 30 * 60_000).toISOString();
    return HttpResponse.json(
      {
        id: 'apt-new',
        slotId: null,
        petId: body.petId ?? 'pet-uuid-001',
        clientId: '22222222-2222-2222-2222-222222222222',
        vetUserId: body.vetUserId ?? 'v1',
        specialtyId: body.specialtyId ?? 'esp1',
        startTime: body.startTime ?? todayAt(12, 0),
        endTime,
        status: 'booked',
      },
      { status: 201 }
    );
  }),

  http.patch('*/v1/scheduling/appointments/:id/status', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({ data: body });
  }),

  http.patch('*/v1/scheduling/appointments/:id/cancel', () => {
    return HttpResponse.json({ status: 'cancelled' });
  }),

  // Clinical Events
  http.post('*/v1/clinical/events', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({ id: 'evt-new', ...body }, { status: 201 });
  }),
];
