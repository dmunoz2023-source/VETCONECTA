/**
 * [M5] Arranca el API Gateway cuando los microservicios ya aceptan conexiones.
 *
 * El gateway pide el contrato (`/docs-json`) de cada servicio una sola vez, al iniciar, y omite los que
 * no responden: si arranca antes que ellos, el Swagger agregado queda sin endpoints. Este script espera
 * a que los seis puertos estén abiertos (hasta GATEWAY_WAIT_TIMEOUT_MS, 90 s por defecto) y después
 * carga el gateway. Si se agota el tiempo, lo arranca igual y avisa cuáles faltaron, para no dejar la API caída.
 *
 * Los puertos se leen de las mismas variables que usa el gateway (`*_SERVICE_PORT`).
 */
const fs = require('fs');
const net = require('net');
const path = require('path');

const SERVICES = [
  { name: 'auth-service', port: Number(process.env.AUTH_SERVICE_PORT || 3001) },
  { name: 'clients-pets-service', port: Number(process.env.CLIENTS_PETS_SERVICE_PORT || 3002) },
  { name: 'clinical-records-service', port: Number(process.env.CLINICAL_SERVICE_PORT || 3003) },
  { name: 'scheduling-service', port: Number(process.env.SCHEDULING_SERVICE_PORT || 3004) },
  { name: 'notifications-service', port: Number(process.env.NOTIFICATIONS_SERVICE_PORT || 3005) },
  { name: 'clinic-catalog-service', port: Number(process.env.CATALOG_SERVICE_PORT || 3006) },
];

const RETRY_MS = 500;

/** `true` si algo acepta conexiones en ese puerto de esta máquina. */
function isOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port, host });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

/** Espera a que todos los servicios respondan. Devuelve los que siguen sin responder al agotarse el tiempo. */
async function waitForServices(services, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let pending = services;

  while (pending.length > 0) {
    const results = await Promise.all(pending.map(async (service) => [service, await isOpen(service.port)]));
    pending = results.filter(([, open]) => !open).map(([service]) => service);
    if (pending.length === 0 || Date.now() >= deadline) break;
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
  }
  return pending;
}

async function main() {
  const timeoutMs = Number(process.env.GATEWAY_WAIT_TIMEOUT_MS || 90000);
  const missing = await waitForServices(SERVICES, timeoutMs);

  if (missing.length > 0) {
    const list = missing.map((service) => `${service.name} (:${service.port})`).join(', ');
    console.warn(`[start-gateway] Sin respuesta tras ${timeoutMs} ms: ${list}. Se inicia el gateway igual.`);
  } else {
    console.log('[start-gateway] Los seis microservicios responden; se inicia el gateway.');
  }

  prepareOpenApiExportDir();
  require(path.join(__dirname, '..', 'apps', 'backend', 'api-gateway', 'dist', 'apps', 'backend', 'api-gateway', 'src', 'main.js'));
}

/**
 * El gateway escribe `infra/docs/openapi/openapi.yaml` al arrancar. En la imagen de Docker esa carpeta es un
 * enlace a /tmp (el sistema de archivos es de solo lectura); aquí se crea su destino. Si no es un enlace
 * (desarrollo local), no se hace nada.
 */
function prepareOpenApiExportDir() {
  const link = path.join(__dirname, '..', 'infra', 'docs', 'openapi');
  try {
    if (fs.lstatSync(link).isSymbolicLink()) {
      fs.mkdirSync(path.resolve(path.dirname(link), fs.readlinkSync(link)), { recursive: true });
    }
  } catch {
    // La carpeta no existe o no es un enlace: el gateway la crea por su cuenta.
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('[start-gateway] No se pudo iniciar el gateway:', error);
    process.exit(1);
  });
}

module.exports = { isOpen, waitForServices };
