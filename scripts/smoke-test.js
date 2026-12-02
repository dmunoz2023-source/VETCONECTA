#!/usr/bin/env node
/**
 * [M5] Prueba de humo del ambiente desplegado (o de uno local).
 *
 *   SMOKE_PASSWORD='<contraseña de los usuarios de prueba>' node scripts/smoke-test.js <URL de la API> [URL del panel]
 *
 * Ejemplo local:  SMOKE_PASSWORD='...' node scripts/smoke-test.js http://localhost:3000 http://localhost:5173
 *
 * Comprueba: HTTPS, que el Swagger agregado traiga las rutas de cada servicio, el login de cada rol, algunas lecturas
 * protegidas, que sin token se responda 401, la ruta pública de contacto de la clínica (BR-11) y el CORS
 * hacia el panel. Termina con código 1 si algo falla. Requiere Node 18 o superior (usa `fetch`).
 */
const [apiArg, panelArg] = process.argv.slice(2);
const password = process.env.SMOKE_PASSWORD;

if (!apiArg || !password) {
  console.error("Uso: SMOKE_PASSWORD='...' node scripts/smoke-test.js <URL de la API> [URL del panel]");
  process.exit(2);
}

const api = apiArg.replace(/\/+$/, '');
const panel = panelArg ? panelArg.replace(/\/+$/, '') : null;
// Prefijos que debe traer el Swagger agregado, uno por servicio que publica su contrato.
const REQUIRED_PREFIXES = ['/v1/auth', '/v1/clinical', '/v1/scheduling', '/v1/catalog'];
// clients-pets-service todavía no publica su contrato en `develop` (lo agrega la documentación de M6):
// si falta solo es un aviso; cuando se integre, mover estos prefijos a REQUIRED_PREFIXES.
const PENDING_PREFIXES = ['/v1/clients', '/v1/pets'];
const USERS = [
  { role: 'admin', identifier: 'admin@vetconecta.cl' },
  { role: 'vet', identifier: 'veterinario@vetconecta.cl' },
  { role: 'reception', identifier: 'recepcion@vetconecta.cl' },
  { role: 'owner', identifier: 'dueno1@vetconecta.cl' },
];

const results = [];
function record(status, name, detail = '') {
  results.push({ status, name });
  console.log(`${status.padEnd(4)} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function request(method, pathname, { token, headers = {}, body } = {}) {
  const response = await fetch(`${api}${pathname}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // La respuesta no es JSON.
  }
  return { status: response.status, headers: response.headers, json };
}

async function check(name, fn) {
  try {
    await fn();
  } catch (error) {
    record('FAIL', name, error.cause?.code || error.message);
  }
}

async function main() {
  console.log(`API: ${api}${panel ? ` | Panel: ${panel}` : ''}\n`);

  const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)/.test(api);
  if (api.startsWith('https://')) record('PASS', 'La API se sirve por HTTPS');
  else record(isLocal ? 'WARN' : 'FAIL', 'La API se sirve por HTTPS', isLocal ? 'es un ambiente local' : 'la URL no usa https://');

  await check('Swagger agregado (/docs-json)', async () => {
    const res = await request('GET', '/docs-json');
    const paths = Object.keys(res.json?.paths || {});
    const lacking = (prefixes) => prefixes.filter((prefix) => !paths.some((path) => path.startsWith(prefix)));
    const missing = lacking(REQUIRED_PREFIXES);
    if (res.status !== 200 || missing.length > 0) {
      record('FAIL', 'Swagger agregado (/docs-json)', `estado ${res.status}; sin rutas de: ${missing.join(', ') || 'ninguno'}. Si faltan servicios, el gateway arrancó antes que ellos: reinícialo`);
      return;
    }
    record('PASS', 'Swagger agregado (/docs-json)', `${paths.length} rutas`);

    const pending = lacking(PENDING_PREFIXES);
    if (pending.length > 0) record('WARN', 'Swagger de clientes y mascotas', `no aparece ${pending.join(', ')}: clients-pets-service aún no publica su contrato`);
  });

  const tokens = {};
  for (const user of USERS) {
    await check(`Login de ${user.role}`, async () => {
      const res = await request('POST', '/v1/auth/login', { body: { identifier: user.identifier, password } });
      if ((res.status === 200 || res.status === 201) && res.json?.accessToken && res.json.role === user.role) {
        tokens[user.role] = res.json.accessToken;
        record('PASS', `Login de ${user.role}`);
      } else {
        record('FAIL', `Login de ${user.role}`, `estado ${res.status} ${res.json?.error || ''}`.trim());
      }
    });
  }

  const reads = [
    ['reception', '/v1/clients?limit=1', 'Clientes (recepción)'],
    ['reception', '/v1/catalog/specialties', 'Especialidades (catálogo)'],
    ['reception', '/v1/catalog/vets', 'Veterinarios (catálogo)'],
    ['vet', '/v1/clinical/pets/33333333-3333-3333-3333-333333333331/carnet', 'Carnet de una mascota (veterinario)'],
  ];
  for (const [role, pathname, name] of reads) {
    await check(name, async () => {
      if (!tokens[role]) return record('FAIL', name, `sin token de ${role}`);
      const res = await request('GET', pathname, { token: tokens[role] });
      if (res.status === 200) record('PASS', name);
      else record('FAIL', name, `estado ${res.status} ${res.json?.error || ''}`.trim());
    });
  }

  await check('Sin token responde 401', async () => {
    const res = await request('GET', '/v1/clients');
    if (res.status === 401) record('PASS', 'Sin token responde 401');
    else record('FAIL', 'Sin token responde 401', `estado ${res.status}`);
  });

  await check('Contacto de la clínica sin sesión (BR-11)', async () => {
    const res = await request('GET', '/v1/catalog/clinic/contact');
    if (res.status === 200) record('PASS', 'Contacto de la clínica sin sesión (BR-11)');
    else record('WARN', 'Contacto de la clínica sin sesión (BR-11)', `estado ${res.status}: debería ser público para el botón de emergencia`);
  });

  if (panel) {
    await check('CORS hacia el panel', async () => {
      const res = await request('OPTIONS', '/v1/auth/login', {
        headers: { Origin: panel, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,authorization' },
      });
      const allowed = res.headers.get('access-control-allow-origin');
      if (allowed === panel) record('PASS', 'CORS hacia el panel', panel);
      else record('FAIL', 'CORS hacia el panel', `el gateway permite "${allowed || 'ningún origen'}", no ${panel}`);
    });

    await check('El panel responde', async () => {
      const res = await fetch(panel, { signal: AbortSignal.timeout(15000) });
      const deep = await fetch(`${panel}/clients`, { signal: AbortSignal.timeout(15000) });
      if (res.ok && deep.ok) record('PASS', 'El panel responde, también en una ruta interna (/clients)');
      else record('FAIL', 'El panel responde', `inicio ${res.status}, /clients ${deep.status}: revisa la regla de redirección a index.html`);
    });
  }

  const failed = results.filter((r) => r.status === 'FAIL').length;
  const warned = results.filter((r) => r.status === 'WARN').length;
  console.log(`\n${results.length - failed - warned} correctas, ${warned} avisos, ${failed} fallas.`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
