import type { Page } from '@playwright/test';
import { createMockJwt, decodeJwtPayload, type UserRole } from './auth';

export interface MockClient {
  id: string;
  userId: string;
  rut: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  address: string | null;
  district: string | null;
  active: boolean;
}

export interface MockPet {
  id: string;
  clientId: string;
  name: string;
  species: string;
  breed: string | null;
  sex: string | null;
  birthDate: string | null;
  color: string | null;
  microchip: string | null;
  photoUrl: string | null;
  active: boolean;
  age: { years: number; months: number; displayAge: string } | null;
}

export interface MockAppointment {
  id: string;
  slotId?: string;
  petId?: string;
  title: string;
  patientName: string;
  clientName: string;
  phone: string;
  vetId: string;
  vetName: string;
  specialtyId: string;
  specialtyName: string;
  start: string;
  end: string;
  /** Valores de la API (scheduling.appointments), en inglés como en el backend real (DEF-M1-002). */
  status: 'booked' | 'confirmed' | 'completed' | 'cancelled' | 'no_show' | 'bloqueado';
}

export interface MockClinicalEvent {
  id: string;
  petId: string;
  veterinarianId: string;
  type: 'consultation' | 'vaccine' | 'checkup';
  date: string;
  weightKg: number | null;
  temperatureC: number | null;
  reason: string;
  diagnosis: string | null;
  notes: string | null;
  nextCheckup: string | null;
}

export interface MockState {
  clients: MockClient[];
  pets: MockPet[];
  appointments: MockAppointment[];
  clinicalEvents: MockClinicalEvent[];
}

function todayAtIso(hour: number, minute: number): string {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function computeDisplayAge(birthDate: string | null): MockPet['age'] {
  if (!birthDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!match) return null;
  const [, y, m, d] = match.map(Number);
  const birth = new Date(y, m - 1, d);
  const today = new Date();
  let years = today.getFullYear() - birth.getFullYear();
  let months = today.getMonth() - birth.getMonth();
  if (today.getDate() < birth.getDate()) months--;
  if (months < 0) {
    years--;
    months += 12;
  }
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} año${years > 1 ? 's' : ''}`);
  if (months > 0) parts.push(`${months} mes${months > 1 ? 'es' : ''}`);
  return {
    years: Math.max(0, years),
    months: Math.max(0, months),
    displayAge: parts.length ? parts.join(' y ') : 'Menos de un mes',
  };
}

const VET_NAMES: Record<string, string> = {
  v1: 'Dr. Ricardo Silva',
  v2: 'Dra. Elena Rostova',
};

const SPECIALTY_NAMES: Record<string, string> = {
  esp1: 'Medicina General',
  esp2: 'Inmunología',
  esp3: 'Cirugía',
};

export async function installPanelMockApi(page: Page): Promise<MockState> {
  const state: MockState = {
    clients: [
      {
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
      },
      {
        id: '22222222-2222-2222-2222-222222222223',
        userId: '55555555-5555-5555-5555-555555555554',
        rut: '9.876.543-2',
        firstName: 'Owner',
        lastName: 'Two',
        email: 'dueno2@vetconecta.cl',
        phone: '+56922222222',
        address: 'Calle Bulnes 567',
        district: 'Padre Las Casas',
        active: true,
      },
    ],
    pets: [
      {
        id: '33333333-3333-3333-3333-333333333331',
        clientId: '22222222-2222-2222-2222-222222222222',
        name: 'Polo',
        species: 'dog',
        breed: 'Labrador',
        sex: 'male',
        birthDate: '2025-05-10',
        color: 'Dorado',
        microchip: '985112345678901',
        photoUrl: null,
        active: true,
        age: computeDisplayAge('2025-05-10'),
      },
      {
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
        age: computeDisplayAge('2021-08-20'),
      },
    ],
    appointments: [
      {
        id: 'apt-001',
        slotId: 's1',
        petId: '33333333-3333-3333-3333-333333333331',
        title: 'Consulta General - Perlita',
        patientName: 'Perlita',
        clientName: 'María González',
        phone: '+56 9 8765 4321',
        vetId: 'v1',
        vetName: 'Dr. Ricardo Silva',
        specialtyId: 'esp1',
        specialtyName: 'Medicina General',
        start: todayAtIso(9, 0),
        end: todayAtIso(9, 30),
        status: 'confirmed',
      },
      {
        id: 'apt-002',
        slotId: 's2',
        petId: '33333333-3333-3333-3333-333333333332',
        title: 'Control Vacuna - Simba',
        patientName: 'Simba',
        clientName: 'Carlos Muñoz',
        phone: '+56 9 1234 5678',
        vetId: 'v2',
        vetName: 'Dra. Elena Rostova',
        specialtyId: 'esp2',
        specialtyName: 'Inmunología',
        start: todayAtIso(10, 30),
        end: todayAtIso(11, 0),
        status: 'booked',
      },
    ],
    clinicalEvents: [
      {
        id: 'evt-001',
        petId: '33333333-3333-3333-3333-333333333331',
        veterinarianId: '55555555-5555-5555-5555-555555555551',
        type: 'vaccine',
        date: new Date().toISOString(),
        weightKg: 12.4,
        temperatureC: 38.5,
        reason: 'Control anual',
        diagnosis: null,
        notes: 'Paciente en buen estado.',
        nextCheckup: null,
      },
    ],
  };

  await page.route('**/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    const method = request.method().toUpperCase();
    const authHeader = request.headers()['authorization'] || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    const jwtUser = token ? decodeJwtPayload(token) : null;

    const json = (status: number, data: unknown) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(data),
      });

    // 1. Auth
    if (pathname === '/v1/auth/login' && method === 'POST') {
      const body = request.postDataJSON() as { identifier?: string; password?: string };
      const identifier = (body.identifier || '').trim().toLowerCase();
      if (identifier === 'error@vetconecta.cl' || body.password === 'ClaveIncorrecta123') {
        return json(401, { statusCode: 401, error: 'UNAUTHORIZED', message: 'Credenciales inválidas' });
      }
      const role: UserRole = identifier.includes('owner') || identifier.includes('dueno')
        ? 'owner'
        : identifier.includes('admin')
          ? 'admin'
          : identifier.includes('recep')
            ? 'reception'
            : 'vet';
      return json(201, {
        accessToken: createMockJwt(role, { email: identifier }),
        role,
        email: identifier,
      });
    }

    if (!jwtUser) {
      return json(401, { statusCode: 401, error: 'UNAUTHORIZED', message: 'Falta el token Bearer.' });
    }

    // 2. Clients
    if (pathname === '/v1/clients/me/pets' && method === 'GET') {
      if (jwtUser.role !== 'owner') return json(403, { statusCode: 403, message: 'Forbidden' });
      const ownPets = state.pets.filter((p) => p.active && p.clientId === jwtUser.clientId);
      return json(200, ownPets);
    }

    if (pathname === '/v1/clients' && method === 'GET') {
      const q = (url.searchParams.get('q') || '').trim().toLowerCase();
      const filtered = state.clients.filter(
        (c) =>
          c.active &&
          (!q ||
            `${c.firstName} ${c.lastName}`.toLowerCase().includes(q) ||
            c.rut.toLowerCase().includes(q) ||
            (c.phone || '').includes(q)),
      );
      return json(200, {
        data: filtered,
        meta: { total: filtered.length, page: 1, limit: 10 },
      });
    }

    if (pathname === '/v1/clients' && method === 'POST') {
      if (jwtUser.role !== 'reception' && jwtUser.role !== 'admin') {
        return json(403, { statusCode: 403, message: 'Forbidden' });
      }
      const body = request.postDataJSON() as Partial<MockClient>;
      const created: MockClient = {
        id: `client-${Date.now()}`,
        userId: `user-${Date.now()}`,
        rut: body.rut || '',
        firstName: body.firstName || '',
        lastName: body.lastName || '',
        email: body.email || '',
        phone: body.phone ?? null,
        address: body.address ?? null,
        district: body.district ?? null,
        active: true,
      };
      state.clients.push(created);
      return json(201, created);
    }

    const clientMatch = /^\/v1\/clients\/([^/]+)$/.exec(pathname);
    if (clientMatch && method === 'GET') {
      const client = state.clients.find((c) => c.id === clientMatch[1]);
      if (!client) return json(404, { statusCode: 404, message: 'Cliente no encontrado' });
      return json(200, {
        ...client,
        pets: state.pets.filter((p) => p.active && p.clientId === client.id),
      });
    }

    // 3. Pets
    if (pathname === '/v1/pets' && method === 'POST') {
      if (jwtUser.role !== 'reception' && jwtUser.role !== 'admin') {
        return json(403, { statusCode: 403, message: 'Solo recepción o admin puede crear mascotas' });
      }
      const body = request.postDataJSON() as Partial<MockPet>;
      const created: MockPet = {
        id: `33333333-3333-3333-3333-${String(Date.now()).slice(-12).padStart(12, '0')}`,
        clientId: body.clientId || '',
        name: body.name || '',
        species: body.species || 'dog',
        breed: body.breed ?? null,
        sex: body.sex ?? null,
        birthDate: body.birthDate ?? null,
        color: body.color ?? null,
        microchip: body.microchip ?? null,
        photoUrl: null,
        active: true,
        age: computeDisplayAge(body.birthDate ?? null),
      };
      state.pets.push(created);
      return json(201, created);
    }

    const petMatch = /^\/v1\/pets\/([^/]+)$/.exec(pathname);
    if (petMatch && method === 'GET') {
      const pet = state.pets.find((p) => p.id === petMatch[1]);
      if (!pet) return json(404, { statusCode: 404, message: 'Mascota no encontrada' });
      return json(200, pet);
    }

    if (petMatch && method === 'DELETE') {
      if (jwtUser.role !== 'admin') {
        return json(403, { statusCode: 403, message: 'Solo admin puede desactivar mascotas' });
      }
      const pet = state.pets.find((p) => p.id === petMatch[1]);
      if (!pet) return json(404, { statusCode: 404, message: 'Mascota no encontrada' });
      pet.active = false;
      return json(200, { deleted: true });
    }

    // 4. Clinical Events & Carnet
    if (pathname === '/v1/clinical/events' && method === 'POST') {
      if (jwtUser.role !== 'vet') {
        return json(403, { statusCode: 403, message: 'Solo veterinarios pueden registrar eventos' });
      }
      const body = request.postDataJSON() as Partial<MockClinicalEvent>;
      const created: MockClinicalEvent = {
        id: `evt-${Date.now()}`,
        petId: body.petId || '',
        veterinarianId: jwtUser.sub || '55555555-5555-5555-5555-555555555551',
        type: body.type || 'consultation',
        date: body.date || new Date().toISOString(),
        weightKg: body.weightKg ?? null,
        temperatureC: body.temperatureC ?? null,
        reason: body.reason || '',
        diagnosis: body.diagnosis ?? null,
        notes: body.notes ?? null,
        nextCheckup: body.nextCheckup ?? null,
      };
      state.clinicalEvents.unshift(created);
      return json(201, created);
    }

    const carnetMatch = /^\/v1\/clinical\/pets\/([^/]+)\/carnet$/.exec(pathname);
    if (carnetMatch && method === 'GET') {
      const petId = carnetMatch[1];
      const pet = state.pets.find((p) => p.id === petId);
      if (jwtUser.role === 'owner' && pet && pet.clientId !== jwtUser.clientId) {
        return json(403, { statusCode: 403, message: 'No tienes acceso a esta mascota (BR-8)' });
      }
      return json(200, state.clinicalEvents.filter((e) => e.petId === petId));
    }

    // [FIX-N4] Catálogo: la agenda carga de aquí los veterinarios y especialidades de sus filtros
    // y de la reserva telefónica (mismos ids que usan las citas de prueba).
    if (pathname === '/v1/catalog/vets' && method === 'GET') {
      return json(
        200,
        Object.entries(VET_NAMES).map(([userId, name], index) => {
          const [firstName, ...rest] = name.replace(/^Dra?\.\s*/, '').split(' ');
          return {
            userId,
            firstName,
            lastName: rest.join(' '),
            professionalLicense: `MV-000${index + 1}`,
            photoUrl: null,
            active: true,
          };
        }),
      );
    }
    if (pathname === '/v1/catalog/specialties' && method === 'GET') {
      return json(
        200,
        Object.entries(SPECIALTY_NAMES).map(([id, name]) => ({ id, name, durationMinutes: 30, active: true })),
      );
    }

    // 5. Scheduling / Agenda
    if (pathname === '/v1/scheduling/appointments' && method === 'GET') {
      const vetId = url.searchParams.get('vetId');
      const specialtyId = url.searchParams.get('specialtyId');
      const status = url.searchParams.get('status');
      const filtered = state.appointments.filter(
        (a) =>
          (!vetId || vetId === 'all' || a.vetId === vetId) &&
          (!specialtyId || specialtyId === 'all' || a.specialtyId === specialtyId) &&
          (!status || status === 'all' || a.status === status),
      );
      return json(200, { data: filtered });
    }

    if (pathname === '/v1/scheduling/availability' && method === 'GET') {
      const from = url.searchParams.get('from') || new Date().toISOString().slice(0, 10);
      return json(200, [
        { startTime: `${from}T09:00:00-03:00`, endTime: `${from}T09:30:00-03:00` },
        { startTime: `${from}T12:00:00-03:00`, endTime: `${from}T12:30:00-03:00` },
      ]);
    }

    if (/^\/v1\/scheduling\/vets\/[^/]+\/blocks$/.test(pathname) && method === 'GET') {
      return json(200, []);
    }

    if (pathname === '/v1/scheduling/appointments' && method === 'POST') {
      const body = request.postDataJSON() as {
        petId: string;
        vetUserId: string;
        specialtyId: string;
        startTime: string;
      };
      const startDate = new Date(body.startTime);
      const endDate = new Date(startDate.getTime() + 30 * 60_000);
      const startIso = startDate.toISOString();
      const endIso = endDate.toISOString();

      const conflict = state.appointments.some(
        (a) =>
          a.vetId === body.vetUserId &&
          a.status !== 'cancelled' &&
          new Date(a.start).getTime() < endDate.getTime() &&
          new Date(a.end).getTime() > startDate.getTime(),
      );
      if (conflict) {
        return json(409, {
          statusCode: 409,
          error: 'SLOT_ALREADY_TAKEN',
          message: 'El bloque horario seleccionado ya fue reservado por otro usuario.',
        });
      }

      const pet = state.pets.find((p) => p.id === body.petId);
      const client = pet ? state.clients.find((c) => c.id === pet.clientId) : undefined;
      const specialtyName = SPECIALTY_NAMES[body.specialtyId] || 'Consulta';
      const created: MockAppointment = {
        id: `apt-${Date.now()}`,
        petId: body.petId,
        title: `${specialtyName} - ${pet?.name || 'Mascota'}`,
        patientName: pet?.name || '',
        clientName: client ? `${client.firstName} ${client.lastName}` : '',
        phone: client?.phone || '',
        vetId: body.vetUserId,
        vetName: VET_NAMES[body.vetUserId] || 'Veterinario',
        specialtyId: body.specialtyId,
        specialtyName,
        start: startIso,
        end: endIso,
        status: 'booked',
      };
      state.appointments.push(created);
      return json(201, {
        id: created.id,
        slotId: null,
        petId: body.petId,
        clientId: client?.id || '',
        vetUserId: body.vetUserId,
        specialtyId: body.specialtyId,
        startTime: startIso,
        endTime: endIso,
        status: 'booked',
      });
    }

    const statusMatch = /^\/v1\/scheduling\/appointments\/([^/]+)\/status$/.exec(pathname);
    if (statusMatch && method === 'PATCH') {
      const body = request.postDataJSON() as { status: MockAppointment['status'] };
      // Igual que UpdateEstadoDto del backend: solo "completed" o "no_show".
      if (body.status !== 'completed' && body.status !== 'no_show') {
        return json(400, { statusCode: 400, message: 'status debe ser "completed" o "no_show"' });
      }
      const apt = state.appointments.find((a) => a.id === statusMatch[1]);
      if (!apt) return json(404, { statusCode: 404, message: 'Cita no encontrada' });
      apt.status = body.status;
      return json(200, { data: apt });
    }

    const cancelMatch = /^\/v1\/scheduling\/appointments\/([^/]+)\/cancel$/.exec(pathname);
    if (cancelMatch && method === 'PATCH') {
      const apt = state.appointments.find((a) => a.id === cancelMatch[1]);
      if (!apt) return json(404, { statusCode: 404, message: 'Cita no encontrada' });
      apt.status = 'cancelled';
      return json(200, { data: apt });
    }

    return json(404, { statusCode: 404, error: 'NOT_FOUND', message: `Unhandled mock route: ${method} ${pathname}` });
  });

  return state;
}
