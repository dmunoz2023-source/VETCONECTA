/**
 * [M5] Procesos de VetConecta para PM2 (Diseño de microservicios §14): el gateway y los seis
 * microservicios corren juntos en una sola máquina o contenedor.
 *
 * Uso (después de `npm ci` y de compilar cada servicio):
 *   pm2 start ecosystem.config.js        # o `pm2-runtime start ecosystem.config.js` dentro del contenedor
 *   pm2 logs · pm2 restart scheduling-service
 *
 * Puertos: la plataforma de despliegue define la variable PORT para el proceso que recibe tráfico, y
 * todos los servicios la leen. Por eso cada microservicio fija aquí su propio PORT (3001 a 3006) y
 * solo el gateway usa el PORT de la plataforma (3000 si no hay ninguno). Los microservicios no se
 * exponen: solo el gateway recibe tráfico externo.
 *
 * Base de datos: cada servicio recibe sus propias DB_NAME, DB_USERNAME y DB_PASSWORD, tomadas de las
 * variables con prefijo o de las comunes (ver scripts/db-config.js).
 */
const path = require('path');
const { SERVICES, dbSettings } = require('./scripts/db-config');

const BACKEND = path.join(__dirname, 'apps', 'backend');

/** Opciones comunes: reinicio automático ante caídas (NFR-2) y hora en cada línea del log. */
const common = {
  autorestart: true,
  max_restarts: 10,
  min_uptime: '10s',
  time: true,
};

/** Quita las variables sin valor: PM2 las convertiría en el texto "undefined". */
const definedOnly = (env) => Object.fromEntries(Object.entries(env).filter(([, value]) => value !== undefined && value !== ''));

const microservice = (service) => {
  const db = dbSettings(service);

  return {
    ...common,
    name: service.name,
    // Igual que `npm run start:prod` de cada servicio: se ejecuta desde su carpeta.
    cwd: path.join(BACKEND, service.name),
    script: `dist/apps/backend/${service.name}/src/main.js`,
    env: definedOnly({
      PORT: service.port,
      DB_NAME: db.database,
      DB_USERNAME: db.user,
      DB_PASSWORD: db.password,
      // notifications-service es el único que lee el esquema de una variable (por defecto `notifications`).
      DB_SCHEMA: service.name === 'notifications-service' ? service.schema : undefined,
    }),
  };
};

module.exports = {
  apps: [
    ...SERVICES.map(microservice),
    {
      ...common,
      name: 'api-gateway',
      cwd: path.join(BACKEND, 'api-gateway'),
      // Espera a que los microservicios respondan: el gateway arma el Swagger agregado una sola vez al iniciar.
      script: path.join(__dirname, 'scripts', 'start-gateway.js'),
      env: { PORT: process.env.PORT || 3000 },
    },
  ],
};
