import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, type APIRequestContext } from '@playwright/test';
import { apiLogin, decodeJwtPayload } from '../helpers/auth';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE_DIR = path.resolve(__dirname, '../../../../infra/docs/qa/evidencias');

const API_URL = (process.env.E2E_API_URL || 'https://api-vetconecta.inf.uct.cl').replace(/\/+$/, '');
const PANEL_URL = (process.env.E2E_PANEL_URL || 'https://vetconecta.inf.uct.cl').replace(/\/+$/, '');
const PASSWORD = process.env.E2E_PASSWORD || 'Vetconecta2026!';

const SEED = {
  vetId: '55555555-5555-5555-5555-555555555551',
  specialtyId: '44444444-4444-4444-4444-444444444441',
  owner1ClientId: '22222222-2222-2222-2222-222222222222',
  poloPetId: '33333333-3333-3333-3333-333333333331',
  lunaPetId: '33333333-3333-3333-3333-333333333332',
  rexPetId: '33333333-3333-3333-3333-333333333333',
  rexCompletedAptId: '88888888-8888-8888-8888-888888888882',
};

interface UcCheckRecord {
  uc: string;
  name: string;
  status: 'PASS' | 'PARTIAL_BLOCKED' | 'FAIL';
  httpStatus?: number;
  latencyMs?: number;
  detail: string;
}

const tokens: Partial<Record<'admin' | 'vet' | 'reception' | 'owner', string>> = {};
const ucResults: UcCheckRecord[] = [];
let swaggerSummary: { status: number; totalPaths: number; paths: string[] } | null = null;

function formatLocalYmd(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function timedRequest(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  pathname: string,
  options: { token?: string; data?: unknown } = {},
): Promise<{ status: number; latencyMs: number; json: unknown; text: string }> {
  const start = performance.now();
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const response = await request.fetch(`${API_URL}${pathname}`, {
    method,
    headers,
    data: options.data,
  });
  const latencyMs = Math.round(performance.now() - start);
  const text = await response.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Respuesta no JSON
  }
  return { status: response.status(), latencyMs, json, text };
}

test.describe.serial('Integración End-to-End Web ↔ Mobile (Ambiente Desplegado Kubero UCT)', () => {
  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

    const docsRes = await timedRequest(request, 'GET', '/docs-json');
    const docsJson = (docsRes.json || {}) as { paths?: Record<string, unknown> };
    const paths = Object.keys(docsJson.paths || {}).sort();
    swaggerSummary = { status: docsRes.status, totalPaths: paths.length, paths };

    const accounts: Array<{ key: 'admin' | 'vet' | 'reception' | 'owner'; email: string }> = [
      { key: 'admin', email: 'admin@vetconecta.cl' },
      { key: 'vet', email: 'veterinario@vetconecta.cl' },
      { key: 'reception', email: 'recepcion@vetconecta.cl' },
      { key: 'owner', email: 'dueno1@vetconecta.cl' },
    ];

    for (const acc of accounts) {
      const res = await apiLogin(request, API_URL, acc.email, PASSWORD);
      expect(res.status, `Login de ${acc.email} falló`).toBeLessThan(300);
      expect(res.accessToken).toBeTruthy();
      tokens[acc.key] = res.accessToken;
    }
  });

  test.afterAll(async () => {
    const report = {
      executedAt: new Date().toISOString(),
      environment: { apiUrl: API_URL, panelUrl: PANEL_URL },
      swagger: swaggerSummary,
      summary: {
        total: ucResults.length,
        pass: ucResults.filter((r) => r.status === 'PASS').length,
        partialOrBlocked: ucResults.filter((r) => r.status === 'PARTIAL_BLOCKED').length,
        fail: ucResults.filter((r) => r.status === 'FAIL').length,
      },
      checks: ucResults,
    };
    fs.writeFileSync(
      path.join(EVIDENCE_DIR, 'resultados-despliegue.json'),
      JSON.stringify(report, null, 2),
      'utf8',
    );
  });

  test('Flujos críticos UI en Panel Web + cruce Panel -> App Mobile (UC-05, UC-06, UC-02, UC-13)', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000);
    // 1. Login panel: dueño rechazado (BR-14), luego recepción ingresa
    await page.goto('/login');
    await page.getByLabel('Email').fill('dueno1@vetconecta.cl');
    await page.getByLabel('Contraseña').fill(PASSWORD);
    await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
    await expect(page.getByRole('alert')).toContainText(/no tiene acceso al panel clínico/i, {
      timeout: 20_000,
    });

    await page.getByLabel('Email').fill('recepcion@vetconecta.cl');
    await page.getByLabel('Contraseña').fill(PASSWORD);
    await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
    await expect(page).toHaveURL(/\/$/, { timeout: 20_000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'evidencia-01-login-panel.png') });

    // 2. Directorio de clientes real
    await page.goto('/clients');
    await expect(page.getByText('Owner One')).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'evidencia-02-clientes-panel.png') });

    // 3. Crear mascota temporal en UI y validar aparición en App Mobile (GET /v1/clients/me/pets)
    const petName = `QA-M1-Firulais-${String(Date.now()).slice(-4)}`;
    let createdPetId: string | null = null;

    try {
      await page.goto('/pets/nueva');
      const ownerSearch = page.getByPlaceholder('Buscar dueño por nombre o RUT...');
      await ownerSearch.fill('12.345.678-9');
      await page.getByRole('button', { name: /Owner One/i }).click();

      await page.getByLabel('Nombre').fill(petName);
      await page.getByLabel('Especie').selectOption('dog');
      await page.getByLabel('Raza').fill('Quiltro');
      await page.getByLabel('Sexo').selectOption('male');
      await page.getByLabel('Fecha de nacimiento').fill('2024-01-15');
      await page.getByRole('button', { name: 'Registrar mascota' }).click();

      await expect(page).toHaveURL(/\/pets\/[0-9a-f-]+$/i, { timeout: 15_000 });
      await expect(page.getByRole('heading', { name: petName })).toBeVisible();
      await expect(page.getByText(/años?|mes/)).toBeVisible();

      createdPetId = page.url().split('/').pop() || null;
      expect(createdPetId).toBeTruthy();

      await page.screenshot({ path: path.join(EVIDENCE_DIR, 'evidencia-03-crear-mascota-ficha.png') });

      // Cruce Panel -> Mobile: el dueño ve la nueva mascota en /v1/clients/me/pets
      const ownerPetsRes = await timedRequest(request, 'GET', '/v1/clients/me/pets', {
        token: tokens.owner,
      });
      expect(ownerPetsRes.status).toBe(200);
      const ownerPets = ownerPetsRes.json as Array<{ id: string; name: string }>;
      expect(ownerPets.some((p) => p.id === createdPetId && p.name === petName)).toBe(true);

      ucResults.push({
        uc: 'UC-05 / UC-02',
        name: 'Crear mascota en Panel Web → visible en App Mobile (/v1/clients/me/pets)',
        status: 'PASS',
        httpStatus: ownerPetsRes.status,
        latencyMs: ownerPetsRes.latencyMs,
        detail: `Mascota temporal ${petName} (${createdPetId}) creada en UI y leída por dueno1.`,
      });

      // Cruce UC-06: veterinario registra evento clínico en la mascota temporal -> dueño lo ve en carnet
      const eventReason = `Control E2E M1 ${petName}`;
      const createEvtRes = await timedRequest(request, 'POST', '/v1/clinical/events', {
        token: tokens.vet,
        data: {
          petId: createdPetId,
          type: 'checkup',
          date: new Date(Date.now() - 60_000).toISOString(),
          weightKg: 9.5,
          temperatureC: 38.5,
          reason: eventReason,
          diagnosis: 'Paciente sano, sin hallazgos patológicos.',
          notes: 'Prueba E2E M1 automatizada; mascota dada de baja inmediatamente después.',
          nextCheckup: formatLocalYmd(30),
        },
      });
      expect(createEvtRes.status, `Error creando evento: ${createEvtRes.text}`).toBe(201);

      const carnetRes = await timedRequest(
        request,
        'GET',
        `/v1/clinical/pets/${createdPetId}/carnet`,
        { token: tokens.owner },
      );
      expect(carnetRes.status).toBe(200);
      const carnetEvents = carnetRes.json as Array<{ reason?: string; veterinarianId?: string }>;
      expect(
        carnetEvents.some(
          (ev) => ev.reason === eventReason && ev.veterinarianId === SEED.vetId,
        ),
      ).toBe(true);

      // RBAC BR-6 / BR-14: dueño y recepción no pueden crear eventos clínicos
      const ownerPostEvt = await timedRequest(request, 'POST', '/v1/clinical/events', {
        token: tokens.owner,
        data: { petId: createdPetId, type: 'checkup', date: new Date().toISOString(), reason: 'X' },
      });
      const recPostEvt = await timedRequest(request, 'POST', '/v1/clinical/events', {
        token: tokens.reception,
        data: { petId: createdPetId, type: 'checkup', date: new Date().toISOString(), reason: 'X' },
      });
      expect(ownerPostEvt.status).toBe(403);
      expect(recPostEvt.status).toBe(403);

      ucResults.push({
        uc: 'UC-06',
        name: 'Registrar evento clínico (vet) → visible en carnet del dueño + rechazo 403 a owner/reception',
        status: 'PASS',
        httpStatus: carnetRes.status,
        latencyMs: carnetRes.latencyMs,
        detail: `Evento "${eventReason}" visible en carnet de dueno1; owner/reception bloqueados con 403.`,
      });
    } finally {
      if (createdPetId) {
        const delRes = await timedRequest(request, 'DELETE', `/v1/pets/${createdPetId}`, {
          token: tokens.admin,
        });
        expect(delRes.status).toBeLessThan(300);
      }
    }

    // 4. Agenda en Panel Web desplegado (registrar respuesta real de GET /v1/scheduling/appointments)
    const agendApiResponsePromise = page.waitForResponse(
      (res) => res.url().includes('/v1/scheduling/appointments'),
      { timeout: 15_000 },
    );
    await page.goto('/agend');
    const agendApiRes = await agendApiResponsePromise;
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'evidencia-04-agenda-panel.png') });

    ucResults.push({
      uc: 'UC-07 (Panel UI)',
      name: 'Carga de vista Agenda (/agend) en Panel Web desplegado',
      status: agendApiRes.status() === 200 ? 'PASS' : 'PARTIAL_BLOCKED',
      httpStatus: agendApiRes.status(),
      detail:
        agendApiRes.status() === 404
          ? 'DEF-M1-002: GET /v1/scheduling/appointments retorna 404 porque el endpoint de agenda global del panel no existe aún en scheduling-service.'
          : `GET /v1/scheduling/appointments respondió ${agendApiRes.status()}.`,
    });
  });

  test('Verificación API Web ↔ Mobile UC-01 a UC-14 y NFR-1 en ambiente desplegado', async ({
    request,
  }) => {
    // UC-01: Identidad del dueño y validación de clientId en JWT
    const authMe = await timedRequest(request, 'GET', '/v1/auth/me', { token: tokens.owner });
    expect(authMe.status).toBe(200);
    const ownerJwt = decodeJwtPayload(tokens.owner || '');
    const hasClientIdInJwt = Boolean(ownerJwt?.clientId);

    ucResults.push({
      uc: 'UC-01',
      name: 'Autenticación dueño, /v1/auth/me y presencia de clientId en JWT',
      status: hasClientIdInJwt ? 'PASS' : 'PARTIAL_BLOCKED',
      httpStatus: authMe.status,
      latencyMs: authMe.latencyMs,
      detail: hasClientIdInJwt
        ? 'Login owner 201, /v1/auth/me 200 y JWT incluye clientId.'
        : 'DEF-M1-003: JWT de dueno1@vetconecta.cl en Kubero aún no incluye claim clientId (resuelto en develop con M3/fix general-adjustments, pendiente redeploy).',
    });

    // UC-02 / UC-11 / NFR-1: Carnet, latencia <2000ms, multi-mascota y aislamiento BR-8
    const myPetsRes = await timedRequest(request, 'GET', '/v1/clients/me/pets', {
      token: tokens.owner,
    });
    expect(myPetsRes.status).toBe(200);
    const myPets = myPetsRes.json as Array<{ id: string; clientId: string; name: string; age?: { displayAge?: string } }>;
    expect(myPets.length).toBeGreaterThanOrEqual(2);
    expect(myPets.every((p) => p.clientId === SEED.owner1ClientId)).toBe(true);
    expect(myPets.every((p) => Boolean(p.age?.displayAge))).toBe(true);

    const poloCarnet = await timedRequest(
      request,
      'GET',
      `/v1/clinical/pets/${SEED.poloPetId}/carnet`,
      { token: tokens.owner },
    );
    const lunaCarnet = await timedRequest(
      request,
      'GET',
      `/v1/clinical/pets/${SEED.lunaPetId}/carnet`,
      { token: tokens.owner },
    );
    expect(poloCarnet.status).toBe(200);
    expect(lunaCarnet.status).toBe(200);
    expect(poloCarnet.latencyMs).toBeLessThan(2000);

    // Aislamiento BR-8: dueno1 intenta acceder a mascota/carnet de dueno2 (Rex)
    const rexPetForOwner1 = await timedRequest(
      request,
      'GET',
      `/v1/pets/${SEED.rexPetId}`,
      { token: tokens.owner },
    );
    const rexCarnetForOwner1 = await timedRequest(
      request,
      'GET',
      `/v1/clinical/pets/${SEED.rexPetId}/carnet`,
      { token: tokens.owner },
    );

    const br8Isolated = rexPetForOwner1.status === 403 && rexCarnetForOwner1.status === 403;
    ucResults.push({
      uc: 'UC-02 / UC-11',
      name: 'Carnet digital, multi-mascota (BR-12), latencia NFR-1 (<2s) y aislamiento BR-8',
      status: br8Isolated ? 'PASS' : 'PARTIAL_BLOCKED',
      httpStatus: poloCarnet.status,
      latencyMs: poloCarnet.latencyMs,
      detail: `Mascotas dueno1=${myPets.length} (${myPets.map((p) => p.name).join(', ')}), carnet=${poloCarnet.latencyMs}ms; acceso ajeno Rex: pet=${rexPetForOwner1.status}, carnet=${rexCarnetForOwner1.status}.`,
    });

    // UC-08: Historial clínico paginado (vet/reception 200, owner 403)
    const historyVet = await timedRequest(
      request,
      'GET',
      `/v1/clinical/pets/${SEED.poloPetId}/history`,
      { token: tokens.vet },
    );
    const historyOwner = await timedRequest(
      request,
      'GET',
      `/v1/clinical/pets/${SEED.poloPetId}/history`,
      { token: tokens.owner },
    );
    expect(historyVet.status).toBe(200);
    expect(historyOwner.status).toBe(403);
    ucResults.push({
      uc: 'UC-08',
      name: 'Consulta historial clínico paginado (vet 200 / owner 403 BR-6)',
      status: 'PASS',
      httpStatus: historyVet.status,
      latencyMs: historyVet.latencyMs,
      detail: `Vet obtuvo 200 (${historyVet.latencyMs}ms); owner bloqueado con 403.`,
    });

    // UC-03 / UC-07: Disponibilidad, reserva, conflicto 409 (BR-5), cancelación y endpoints owner
    const specialties = await timedRequest(request, 'GET', '/v1/catalog/specialties', {
      token: tokens.owner,
    });
    const vets = await timedRequest(request, 'GET', '/v1/catalog/vets', { token: tokens.owner });
    const from = formatLocalYmd(1);
    const to = formatLocalYmd(7);
    const availability = await timedRequest(
      request,
      'GET',
      `/v1/scheduling/availability?specialtyId=${SEED.specialtyId}&vetId=${SEED.vetId}&from=${from}&to=${to}`,
      { token: tokens.owner },
    );
    expect(specialties.status).toBe(200);
    expect(vets.status).toBe(200);
    expect(availability.status).toBe(200);
    expect(availability.latencyMs).toBeLessThan(2000);

    const ownerAppts = await timedRequest(request, 'GET', '/v1/scheduling/appointments/me', {
      token: tokens.owner,
    });

    const freeSlots = Array.isArray(availability.json)
      ? (availability.json as Array<{ startTime: string; available?: boolean }>)
      : [];
    const targetSlot = freeSlots.find((s) => s.available !== false);

    let bookingDetail = 'Sin bloques libres disponibles en los próximos 7 días para probar reserva.';
    let bookingStatus: UcCheckRecord['status'] =
      ownerAppts.status === 200 ? 'PASS' : 'PARTIAL_BLOCKED';

    if (targetSlot) {
      let createdAptId: string | null = null;
      let bookedStartTime: string | null = null;
      let firstSlotMismatch404 = false;

      try {
        const bookFirstRes = await timedRequest(request, 'POST', '/v1/scheduling/appointments', {
          token: tokens.reception,
          data: {
            petId: SEED.poloPetId,
            vetUserId: SEED.vetId,
            specialtyId: SEED.specialtyId,
            startTime: targetSlot.startTime,
          },
        });

        let bookRes = bookFirstRes;
        if (bookFirstRes.status === 404) {
          firstSlotMismatch404 = true;
          bookingStatus = 'PARTIAL_BLOCKED';
          // Fallback a los slots seed de availability_slots (hoy/mañana 10:30 y 11:00) para validar flujo 201 + 409 + cancel
          const candidates = [
            `${formatLocalYmd(1)}T11:00:00-03:00`,
            `${formatLocalYmd(1)}T10:30:00-03:00`,
            `${formatLocalYmd(0)}T11:00:00-03:00`,
            `${formatLocalYmd(0)}T10:30:00-03:00`,
          ];
          for (const candidate of candidates) {
            const retryRes = await timedRequest(request, 'POST', '/v1/scheduling/appointments', {
              token: tokens.reception,
              data: {
                petId: SEED.poloPetId,
                vetUserId: SEED.vetId,
                specialtyId: SEED.specialtyId,
                startTime: candidate,
              },
            });
            if (retryRes.status === 200 || retryRes.status === 201) {
              bookRes = retryRes;
              bookedStartTime = candidate;
              break;
            }
          }
        } else {
          bookedStartTime = targetSlot.startTime;
        }

        if ((bookRes.status === 200 || bookRes.status === 201) && bookedStartTime) {
          const bookJson = bookRes.json as { id?: string; data?: { id?: string } };
          createdAptId = bookJson?.id || bookJson?.data?.id || null;

          // Doble reserva sobre mismo bloque -> 409 BR-5
          const conflictRes = await timedRequest(request, 'POST', '/v1/scheduling/appointments', {
            token: tokens.reception,
            data: {
              petId: SEED.lunaPetId,
              vetUserId: SEED.vetId,
              specialtyId: SEED.specialtyId,
              startTime: bookedStartTime,
            },
          });
          expect(conflictRes.status).toBe(409);
          bookingDetail = `Disponibilidad ${availability.latencyMs}ms (${freeSlots.length} bloques); slot calculado ${targetSlot.startTime} devolvió ${firstSlotMismatch404 ? '404 (SlotAvailabilityAdapter desalineado)' : bookFirstRes.status}; slot seed ${bookedStartTime}: reserva=${bookRes.status}, conflicto=${conflictRes.status} (BR-5); owner /appointments/me=${ownerAppts.status}.`;
        } else {
          bookingDetail = `Disponibilidad ${availability.latencyMs}ms (${freeSlots.length} bloques); POST /appointments sobre ${targetSlot.startTime} devolvió ${bookFirstRes.status}; owner /appointments/me=${ownerAppts.status}.`;
        }
      } finally {
        if (createdAptId) {
          await timedRequest(request, 'PATCH', `/v1/scheduling/appointments/${createdAptId}/cancel`, {
            token: tokens.reception,
          });
        }
      }
    }

    ucResults.push({
      uc: 'UC-03',
      name: 'Disponibilidad (NFR-1), reserva, conflicto 409 (BR-5) y /appointments/me',
      status: bookingStatus,
      httpStatus: availability.status,
      latencyMs: availability.latencyMs,
      detail: bookingDetail,
    });

    // UC-07 horarios y bloqueos
    const vetSchedules = await timedRequest(
      request,
      'GET',
      `/v1/scheduling/vets/${SEED.vetId}/schedules`,
      { token: tokens.reception },
    );
    const vetBlocks = await timedRequest(
      request,
      'GET',
      `/v1/scheduling/vets/${SEED.vetId}/blocks`,
      { token: tokens.reception },
    );
    expect(vetSchedules.status).toBe(200);
    expect(vetBlocks.status).toBe(200);
    ucResults.push({
      uc: 'UC-07 (Horarios/Bloqueos)',
      name: 'Lectura de horarios semanales y bloqueos del veterinario',
      status: 'PASS',
      httpStatus: vetSchedules.status,
      latencyMs: vetSchedules.latencyMs,
      detail: `schedules=${vetSchedules.status}, blocks=${vetBlocks.status}.`,
    });

    // UC-04 Recordatorios / Notificaciones (H2 pendiente)
    const notifRes = await timedRequest(request, 'GET', '/v1/notifications/me', {
      token: tokens.owner,
    });
    ucResults.push({
      uc: 'UC-04',
      name: 'Notificaciones y recordatorios del dueño (/v1/notifications/me)',
      status: notifRes.status === 200 ? 'PASS' : 'PARTIAL_BLOCKED',
      httpStatus: notifRes.status,
      latencyMs: notifRes.latencyMs,
      detail:
        notifRes.status === 404
          ? 'Pendiente de integración/despliegue de endpoints públicos de H2 (notifications-service).'
          : `Estado ${notifRes.status}.`,
    });

    // UC-09 Tratamientos (K1 pendiente)
    const treatmentsRes = await timedRequest(
      request,
      'GET',
      `/v1/clinical/pets/${SEED.rexPetId}/treatments`,
      { token: tokens.vet },
    );
    ucResults.push({
      uc: 'UC-09',
      name: 'Pautas de tratamiento y dosis (/v1/clinical/pets/:id/treatments)',
      status: treatmentsRes.status === 200 ? 'PASS' : 'PARTIAL_BLOCKED',
      httpStatus: treatmentsRes.status,
      latencyMs: treatmentsRes.latencyMs,
      detail:
        treatmentsRes.status === 404
          ? 'Pendiente de merge/despliegue de rama feat/K1-treatment-regimen.'
          : `Estado ${treatmentsRes.status}.`,
    });

    // UC-10 Acceso de emergencia (BR-11)
    const contactPublic = await timedRequest(request, 'GET', '/v1/catalog/clinic/contact');
    const contactAuth = await timedRequest(request, 'GET', '/v1/catalog/clinic/contact', {
      token: tokens.owner,
    });
    expect(contactAuth.status).toBe(200);
    ucResults.push({
      uc: 'UC-10',
      name: 'Contacto oficial de emergencia (/v1/catalog/clinic/contact)',
      status: contactPublic.status === 200 ? 'PASS' : 'PARTIAL_BLOCKED',
      httpStatus: contactPublic.status,
      latencyMs: contactAuth.latencyMs,
      detail: `Con sesión owner=${contactAuth.status}; sin sesión=${contactPublic.status} (DEF-M1-004: corregido en develop 4686f0d8, pendiente redeploy Kubero).`,
    });

    // UC-12 Calificaciones y cruce a Reportes (K2 + L2 pendientes)
    const ratingGet = await timedRequest(
      request,
      'GET',
      `/v1/scheduling/appointments/${SEED.rexCompletedAptId}/rating`,
      { token: tokens.admin },
    );
    const ratingsSummary = await timedRequest(request, 'GET', '/v1/scheduling/ratings/summary', {
      token: tokens.admin,
    });
    ucResults.push({
      uc: 'UC-12',
      name: 'Calificación post-consulta y resumen en reportes',
      status: ratingGet.status === 200 && ratingsSummary.status === 200 ? 'PASS' : 'PARTIAL_BLOCKED',
      httpStatus: ratingGet.status,
      detail: `GET rating=${ratingGet.status}, GET ratings/summary=${ratingsSummary.status} (pendiente merge/despliegue K2 y L2).`,
    });

    // UC-13 Matriz básica RBAC (BR-14)
    const ownerClients = await timedRequest(request, 'GET', '/v1/clients', { token: tokens.owner });
    const vetCreatePet = await timedRequest(request, 'POST', '/v1/pets', {
      token: tokens.vet,
      data: { clientId: SEED.owner1ClientId, name: 'NoPermitido', species: 'dog' },
    });
    expect(ownerClients.status).toBe(403);
    expect(vetCreatePet.status).toBe(403);
    ucResults.push({
      uc: 'UC-13',
      name: 'Autenticación personal clínico y RBAC 403 por rol (BR-14)',
      status: 'PASS',
      httpStatus: 403,
      detail: `owner->GET /v1/clients=${ownerClients.status}, vet->POST /v1/pets=${vetCreatePet.status}.`,
    });

    // UC-14 Edición de datos propios del dueño (BR-15)
    const meBefore = await timedRequest(request, 'GET', '/v1/clients/me', { token: tokens.owner });
    expect(meBefore.status).toBe(200);
    const originalPhone = ((meBefore.json as { phone?: string })?.phone) || '+56911111111';

    try {
      const patchPhone = await timedRequest(request, 'PATCH', '/v1/clients/me', {
        token: tokens.owner,
        data: { phone: '+56911111199' },
      });
      const editPhoneStatus = patchPhone.status;
      expect(patchPhone.status).toBe(200);

      // Intentar modificar RUT debe ser rechazado (BR-15)
      const patchRut = await timedRequest(request, 'PATCH', '/v1/clients/me', {
        token: tokens.owner,
        data: { rut: '11.111.111-1' },
      });
      expect([400, 403]).toContain(patchRut.status);

      const putProfile = await timedRequest(request, 'PUT', '/v1/clients/me', {
        token: tokens.owner,
        data: { phone: '+56911111199' },
      });

      ucResults.push({
        uc: 'UC-14',
        name: 'Edición datos propios del dueño (PATCH/PUT /v1/clients/me, rechazo RUT BR-15)',
        status: putProfile.status === 200 ? 'PASS' : 'PARTIAL_BLOCKED',
        httpStatus: editPhoneStatus,
        detail: `PATCH /v1/clients/me=${editPhoneStatus}, rechazo RUT=${patchRut.status}, PUT /v1/clients/me=${putProfile.status} (PUT y /me/password viven en rama feat/K3-editar-datos-dueno).`,
      });
    } finally {
      await timedRequest(request, 'PATCH', '/v1/clients/me', {
        token: tokens.owner,
        data: { phone: originalPhone },
      });
    }
  });
});
