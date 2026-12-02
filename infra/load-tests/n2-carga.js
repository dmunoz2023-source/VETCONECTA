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
const RACE_SLOTS = 5;

// Nombres verificar contra el Swagger SIN traducción del navegador.
function loginBody(identifier, password) {
  return { identifier, password };
}

// TODO: confirmar con create-cita.dto.ts. Ajustar SOLO esta función.
function bookingBody(owner, slot) {
  return {
    petId: owner.petId,
    vetId: VET_ID,
    specialtyId: SPECIALTY_ID,
    startTime: slot.startTime,
    // clientId: owner.clientId,   // descomentar si el DTO lo pide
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

export const options = {
  scenarios,
  thresholds,
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'max'],
};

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
  if (health.status !== 200) fail(`Humo: ${HEALTH_PATH} respondió ${health.status}`);

  const owners = [];
  for (const email of OWNERS) {
    const token = doLogin(email);
    if (!token) { console.warn(`Login falló para ${email}`); continue; }
    const pets = asList(http.get(`${BASE}/v1/clients/me/pets`, authHeaders(token)).json());
    if (pets.length === 0) { console.warn(`${email} no tiene mascotas`); continue; }
    const me = http.get(`${BASE}/v1/clients/me`, authHeaders(token)).json();
    owners.push({ email, token, petId: pets[0].id, clientId: me.id });
  }
  if (owners.length === 0) fail('Ningún dueño utilizable (login o mascotas).');

  const from = ymd(2);
  const to = ymd(8);
  const av = http.get(
    `${BASE}/v1/scheduling/availability?vetId=${VET_ID}&specialtyId=${SPECIALTY_ID}&from=${from}&to=${to}`,
    authHeaders(owners[0].token),
  );
  if (av.status !== 200) fail(`Disponibilidad respondió ${av.status}: ${av.body}`);
  const slots = asList(av.json());
  if (slots.length < RACE_SLOTS) {
    fail(`Solo hay ${slots.length} bloques libres entre ${from} y ${to}; se necesitan ${RACE_SLOTS}.`);
  }

  return { owners, slots: slots.slice(0, RACE_SLOTS), from, to };
}

// Mejor esfuerzo: cancela las citas creadas en los bloques de la prueba.
export function teardown(data) {
  const starts = new Set(data.slots.map((s) => s.startTime));
  for (const o of data.owners) {
    try {
      const res = http.get(`${BASE}/v1/scheduling/appointments/me`, authHeaders(o.token));
      for (const a of asList(res.json())) {
        const start = a.startTime || a.start_time;
        if (starts.has(start)) {
          http.patch(`${BASE}/v1/scheduling/appointments/${a.id}/cancel`, null, authHeaders(o.token));
        }
      }
    } catch (e) {
      console.warn(`Limpieza incompleta para ${o.email}: ${e}`);
    }
  }
}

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
  check(res, { 'login ok': (r) => r.status === 200 || r.status === 201 });
  sleep(1);
}

export function bookRace(data) {
  const i = Number(__ENV.SLOT);
  const owner = data.owners[(__VU - 1) % data.owners.length];
  const res = http.post(
    `${BASE}/v1/scheduling/appointments`,
    JSON.stringify(bookingBody(owner, data.slots[i])),
    {
      ...authHeaders(owner.token),
      tags: { name: 'POST citas (carrera)' },
      responseCallback: http.expectedStatuses(201, 409),
    },
  );
  if (res.status === 201) {
    bookingCreated.add(1, { slot: String(i) });
  } else if (res.status !== 409) {
    bookingUnexpected.add(1);
    console.warn(`Bloque ${i}: estado inesperado ${res.status} ${String(res.body).slice(0, 200)}`);
  }
}

// ---------------------------------------------------------------- reporte
export function handleSummary(data) {
  return {
    stdout: textSummary(data, { indent: ' ', enableColors: false }),
    'resultados-n2.json': JSON.stringify(data, null, 2),
  };
}
