// N2 — Pruebas de carga básicas sobre endpoints críticos (NFR-1)
//
// Uso:
//   k6 run -e TEST_PASSWORD='<contraseña del seed>' n2-carga.js
// Opcionales: -e BASE_URL=... -e VET_ID=... -e SPECIALTY_ID=... -e HEALTH_PATH=/health
//
// Escenarios (secuenciales, para que no se pisen entre sí):
//   carnet        50 VUs x 2 min   GET /v1/clinical/pets/{petId}/carnet?limit=10
//   availability  50 VUs x 2 min   GET /v1/scheduling/availability (rango de 7 días)
//   login         50 VUs x 2 min   POST /v1/auth/login
//   race_0..4     50 VUs a la vez sobre el MISMO bloque, 5 rondas, 5 bloques distintos
//                 Esperado por bloque: exactamente un 201, el resto 409.

import http from 'k6/http';
import { check, sleep, fail } from 'k6';
import { Counter } from 'k6/metrics';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.2/index.js';

// ---------------------------------------------------------------- configuración
const BASE = __ENV.BASE_URL || 'https://api-vetconecta.inf.uct.cl';
const PASSWORD = __ENV.TEST_PASSWORD;
const VET_ID = __ENV.VET_ID || '55555555-5555-5555-5555-555555555551';
const SPECIALTY_ID = __ENV.SPECIALTY_ID || '44444444-4444-4444-4444-444444444441';
const HEALTH_PATH = __ENV.HEALTH_PATH || '/health';
const OWNERS = [
  'dueno1@vetconecta.cl',
  'dueno2@vetconecta.cl',
  'dueno3@vetconecta.cl',
  'dueno4@vetconecta.cl',
  'dueno5@vetconecta.cl',
];
// Los dueños del seed no tienen client_id en el token (403 en appointments/me),
// así que las reservas de la carrera las hace recepción a nombre del cliente.
const STAFF = [
  'recepcion@vetconecta.cl',
  'recepcion2@vetconecta.cl',
  'recepcion3@vetconecta.cl',
  'recepcion4@vetconecta.cl',
];
// RACE_STARTS: lista (separada por comas) de horas de inicio de bloques que existan en
// scheduling.availability_slots, p. ej. -e RACE_STARTS=2026-12-05T10:00:00-03:00,2026-12-05T10:30:00-03:00
// Se necesita mientras DEF-M1-005 siga abierto (POST /appointments no ve los bloques de /availability).
// Si no se define, la carrera usa los primeros bloques que devuelve GET /availability.
const RACE_STARTS = (__ENV.RACE_STARTS || '').split(',').map((s) => s.trim()).filter(Boolean);
const RACE_SLOTS = RACE_STARTS.length || 5;

// ONLY: ejecuta solo algunos escenarios, p. ej. -e ONLY=carnet,availability,login  o  -e ONLY=race
const ONLY = (__ENV.ONLY || '').split(',').map((s) => s.trim()).filter(Boolean);
const include = (name) =>
  ONLY.length === 0 || ONLY.includes(name) || (name.startsWith('race_') && ONLY.includes('race'));
const RACE_ENABLED = include('race_0');

// Nombres verificar contra el Swagger SIN traducción del navegador.
function loginBody(identifier, password) {
  return { identifier, password };
}

// Campos validados contra el servidor (400 del endpoint): el DTO rechaza vetId y clientId.
// Si el sondeo (PROBE=1) devuelve otro 400, ajustar SOLO esta función.
// START_FORMAT: 'raw' envía la hora tal cual la devuelve availability ("...-03:00");
// 'utc' la convierte a ISO en UTC ("...Z"). Usar -e START_FORMAT=utc si el sondeo lo indica.
const START_FORMAT = __ENV.START_FORMAT || 'raw';

function bookingBody(owner, slot, fmt = START_FORMAT) {
  return {
    petId: owner.petId,
    vetUserId: VET_ID,
    specialtyId: SPECIALTY_ID,
    startTime: fmt === 'utc' ? new Date(slot.startTime).toISOString() : slot.startTime,
  };
}

// ---------------------------------------------------------------- métricas y opciones
const bookingCreated = new Counter('booking_created'); // 201, con tag slot
const bookingUnexpected = new Counter('booking_unexpected'); // ni 201 ni 409

const scenarios = {
  carnet: { executor: 'constant-vus', vus: 50, duration: '2m', exec: 'carnet', startTime: '0s' },
  availability: { executor: 'constant-vus', vus: 50, duration: '2m', exec: 'availability', startTime: '2m30s' },
  login: { executor: 'constant-vus', vus: 50, duration: '2m', exec: 'login', startTime: '5m' },
};
const thresholds = {
  booking_unexpected: ['count==0'],
};
for (const s of ['carnet', 'availability', 'login']) {
  thresholds[`http_req_duration{scenario:${s}}`] = ['p(95)<2000'];
  thresholds[`http_req_failed{scenario:${s}}`] = ['rate<0.01'];
}
for (let i = 0; i < RACE_SLOTS; i++) {
  scenarios[`race_${i}`] = {
    executor: 'per-vu-iterations',
    vus: 50,
    iterations: 1,
    maxDuration: '30s',
    exec: 'bookRace',
    startTime: `${450 + i * 20}s`, // 7m30s en adelante
    env: { SLOT: String(i) },
  };
  // exactamente una reserva por bloque
  thresholds[`booking_created{slot:${i}}`] = ['count==1'];
}

// Aplica ONLY: quita escenarios y umbrales no incluidos y recalcula los inicios en secuencia
// (150 s por escenario de lectura, 20 s por ronda de carrera; igual que el modo completo).
for (const name of Object.keys(scenarios)) {
  if (!include(name)) delete scenarios[name];
}
for (const key of Object.keys(thresholds)) {
  const m = key.match(/scenario:(\w+)\}/);
  if (m && !include(m[1])) delete thresholds[key];
  if ((key.startsWith('booking_')) && !RACE_ENABLED) delete thresholds[key];
}
let startAt = 0;
for (const name of Object.keys(scenarios)) {
  scenarios[name].startTime = `${startAt}s`;
  startAt += name.startsWith('race_') ? 20 : 150;
}

// SETUP_ONLY=1: ejecuta solo setup() y teardown() con una iteración vacía, sin carga.
const SETUP_ONLY = __ENV.SETUP_ONLY === '1';

export const options = SETUP_ONLY
  ? { scenarios: { setup_only: { executor: 'per-vu-iterations', vus: 1, iterations: 1, exec: 'noop' } } }
  : {
      scenarios,
      thresholds,
      summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'max'],
    };

// PROBE=1 (junto a SETUP_ONLY=1): hace UNA reserva con recepción, muestra la respuesta y la cancela.
export function noop(data) {
  if (__ENV.PROBE !== '1') return;
  const staff = data.staff[0];
  for (const fmt of ['raw', 'utc']) {
    const body = bookingBody(data.owners[0], data.slots[0], fmt);
    const res = http.post(`${BASE}/v1/scheduling/appointments`, JSON.stringify(body), authHeaders(staff.token));
    console.log(`PROBE [${fmt}] startTime=${body.startTime} -> ${res.status} ${String(res.body).slice(0, 400)}`);
    if (res.status === 201) {
      let id = null;
      try { id = res.json('id'); } catch (e) { /* sin JSON */ }
      if (!id) { console.warn(`PROBE: 201 sin id legible; cancela a mano el bloque ${data.slots[0].startTime}`); return; }
      const c = http.patch(`${BASE}/v1/scheduling/appointments/${id}/cancel`, null, authHeaders(staff.token));
      console.log(`PROBE PATCH cancel: ${c.status} ${String(c.body).slice(0, 200)}`);
      return;
    }
  }
}

// ---------------------------------------------------------------- utilidades
const JSON_HEADERS = { 'Content-Type': 'application/json' };

function authHeaders(token) {
  return { headers: { ...JSON_HEADERS, Authorization: `Bearer ${token}` } };
}

function asList(body) {
  if (Array.isArray(body)) return body;
  if (body && Array.isArray(body.data)) return body.data;
  return [];
}

function ymd(offsetDays) {
  return new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
}

function warnIfBad(res, label) {
  if (res.status < 200 || res.status >= 300) {
    console.warn(`${label} respondió ${res.status}: ${String(res.body).slice(0, 150)}`);
  }
  return res;
}

function doLogin(email) {
  const res = http.post(
    `${BASE}/v1/auth/login`,
    JSON.stringify(loginBody(email, PASSWORD)),
    { headers: JSON_HEADERS, tags: { name: 'POST login' } },
  );
  if (res.status !== 200 && res.status !== 201) return null;
  const b = res.json();
  return b.accessToken || b.access_token || (b.data && b.data.accessToken) || null;
}

// ---------------------------------------------------------------- setup / teardown
export function setup() {
  if (!PASSWORD) fail('Falta -e TEST_PASSWORD=...');

  const health = http.get(`${BASE}${HEALTH_PATH}`);
  if (health.status === 0 || health.status >= 500) {
    fail(`Humo: ${HEALTH_PATH} respondió ${health.status} (servicio caído o inalcanzable)`);
  }
  if (health.status !== 200) {
    console.warn(`Aviso: ${HEALTH_PATH} respondió ${health.status}; el servicio responde, se valida con el login.`);
  }

  const owners = [];
  for (const email of OWNERS) {
    const token = doLogin(email);
    if (!token) { console.warn(`Login falló para ${email}`); continue; }
    const pets = asList(warnIfBad(http.get(`${BASE}/v1/clients/me/pets`, authHeaders(token)), `${email} GET clients/me/pets`).json());
    if (pets.length === 0) { console.warn(`${email} no tiene mascotas`); continue; }
    const me = warnIfBad(http.get(`${BASE}/v1/clients/me`, authHeaders(token)), `${email} GET clients/me`).json();
    owners.push({ email, token, petId: pets[0].id, clientId: me.id });
  }
  if (owners.length === 0) fail('Ningún dueño utilizable (login o mascotas).');

  const staff = [];
  for (const email of STAFF) {
    const token = doLogin(email);
    if (!token) { console.warn(`Login falló para ${email}`); continue; }
    staff.push({ email, token });
  }
  if (staff.length === 0) fail('Ninguna cuenta de recepción pudo iniciar sesión.');

  // Chequeo temprano: si el dueño no puede leer su carnet, el escenario carnet fallaría entero.
  warnIfBad(
    http.get(`${BASE}/v1/clinical/pets/${owners[0].petId}/carnet?limit=10`, authHeaders(owners[0].token)),
    `${owners[0].email} GET carnet`,
  );
  console.log(`IDs: petId=${owners[0].petId} clientId=${owners[0].clientId}`);

  const from = ymd(2);
  const to = ymd(8);
  const av = http.get(
    `${BASE}/v1/scheduling/availability?vetId=${VET_ID}&specialtyId=${SPECIALTY_ID}&from=${from}&to=${to}`,
    authHeaders(owners[0].token),
  );
  if (av.status !== 200) fail(`Disponibilidad respondió ${av.status}: ${av.body}`);
  const slots = RACE_STARTS.length
    ? RACE_STARTS.map((startTime) => ({ startTime }))
    : asList(av.json());
  if (RACE_ENABLED && slots.length < RACE_SLOTS) {
    fail(`Solo hay ${slots.length} bloques libres entre ${from} y ${to}; se necesitan ${RACE_SLOTS}.`);
  }

  console.log(
    `setup OK: ${owners.length} dueños con mascota, ${slots.length} bloques libres entre ${from} y ${to}. ` +
      `Primer bloque: ${slots[0].startTime}`,
  );

  return { owners, staff, slots: slots.slice(0, RACE_SLOTS), from, to };
}

// La limpieza de las citas creadas la hace cada VU ganador dentro de bookRace().

// ---------------------------------------------------------------- escenarios
export function carnet(data) {
  const o = data.owners[(__VU - 1) % data.owners.length];
  const res = http.get(
    `${BASE}/v1/clinical/pets/${o.petId}/carnet?limit=10`,
    { ...authHeaders(o.token), tags: { name: 'GET carnet' } },
  );
  check(res, { 'carnet 200': (r) => r.status === 200 });
  sleep(1);
}

export function availability(data) {
  const o = data.owners[(__VU - 1) % data.owners.length];
  const res = http.get(
    `${BASE}/v1/scheduling/availability?vetId=${VET_ID}&specialtyId=${SPECIALTY_ID}&from=${data.from}&to=${data.to}`,
    { ...authHeaders(o.token), tags: { name: 'GET disponibilidad' } },
  );
  check(res, { 'disponibilidad 200': (r) => r.status === 200 });
  sleep(1);
}

export function login() {
  const email = OWNERS[(__VU + __ITER) % OWNERS.length];
  const res = http.post(
    `${BASE}/v1/auth/login`,
    JSON.stringify(loginBody(email, PASSWORD)),
    { headers: JSON_HEADERS, tags: { name: 'POST login' } },
  );
  const ok = check(res, { 'login ok': (r) => r.status === 200 || r.status === 201 });
  if (!ok) console.warn(`Login falló bajo carga: ${res.status} ${String(res.body).slice(0, 150)}`);
  sleep(1);
}

export function bookRace(data) {
  const i = Number(__ENV.SLOT);
  const owner = data.owners[(__VU - 1) % data.owners.length];
  const staff = data.staff[(__VU - 1) % data.staff.length];
  const res = http.post(
    `${BASE}/v1/scheduling/appointments`,
    JSON.stringify(bookingBody(owner, data.slots[i])),
    {
      ...authHeaders(staff.token),
      tags: { name: 'POST citas (carrera)' },
      responseCallback: http.expectedStatuses(201, 409),
    },
  );
  if (res.status === 201) {
    bookingCreated.add(1, { slot: String(i) });
    // Libera el bloque para dejar la agenda limpia: espera a que terminen las otras 49 peticiones.
    sleep(8);
    let id = null;
    try { id = res.json('id'); } catch (e) { /* respuesta sin JSON */ }
    if (id) {
      http.patch(`${BASE}/v1/scheduling/appointments/${id}/cancel`, null, {
        ...authHeaders(staff.token),
        tags: { name: 'PATCH cancelar (limpieza)' },
        responseCallback: http.expectedStatuses({ min: 200, max: 204 }),
      });
    } else {
      console.warn(`Bloque ${i}: no pude leer el id de la cita; cancélala a mano (${data.slots[i].startTime}).`);
    }
  } else if (res.status !== 409) {
    bookingUnexpected.add(1);
    if (__VU <= 3) {
      console.warn(`Bloque ${i}: estado inesperado ${res.status} ${String(res.body).slice(0, 200)}`);
    }
  }
}

// ---------------------------------------------------------------- reporte
export function handleSummary(data) {
  return {
    stdout: textSummary(data, { indent: ' ', enableColors: false }),
    'resultados-n2.json': JSON.stringify(data, null, 2),
  };
}
