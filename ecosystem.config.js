/**
 * [M5] Procesos de VetConecta para PM2 (Diseño de microservicios §14): el gateway y los seis
 * microservicios corren juntos en una sola máquina o contenedor.
 *
 * Uso (después de `npm ci` y `npm run build --workspaces --if-present`):
 *   pm2 start ecosystem.config.js        # o `pm2-runtime start ecosystem.config.js` dentro del contenedor
 *   pm2 logs · pm2 restart scheduling-service
 *
 * Puertos: la plataforma de despliegue define la variable PORT para el proceso que recibe tráfico, y
 * todos los servicios la leen. Por eso cada microservicio fija aquí su propio PORT (3001 a 3006) y
 * solo el gateway usa el PORT de la plataforma (3000 si no hay ninguno). Los microservicios no se
 * exponen: solo el gateway recibe tráfico externo.
 */
const path = require('path');

const BACKEND = path.join(__dirname, 'apps', 'backend');

/** Opciones comunes: reinicio automático ante caídas (NFR-2) y hora en cada línea del log. */
const common = {
  autorestart: true,
  max_restarts: 10,
  min_uptime: '10s',
  time: true,
};

const microservice = (name, port) => ({
  ...common,
  name,
  // Igual que `npm run start:prod` de cada servicio: se ejecuta desde su carpeta.
  cwd: path.join(BACKEND, name),
  script: `dist/apps/backend/${name}/src/main.js`,
  env: { PORT: port },
});

module.exports = {
  apps: [
    microservice('auth-service', 3001),
    microservice('clients-pets-service', 3002),
    microservice('clinical-records-service', 3003),
    microservice('scheduling-service', 3004),
    microservice('notifications-service', 3005),
    microservice('clinic-catalog-service', 3006),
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
