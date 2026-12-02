/**
 * [M5] Conexión a la base de datos de cada servicio, compartida por `ecosystem.config.js` (que la
 * entrega a cada proceso) y por `scripts/bootstrap-db.js` (que prepara las bases).
 *
 * Los seis microservicios leen las mismas variables (`DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`), pero
 * en un solo contenedor la plataforma entrega un único valor para cada una. Por eso cada servicio
 * puede tener las suyas con un prefijo (p. ej. `AUTH_DB_NAME`). Orden de prioridad:
 *
 *   1. `<PREFIJO>_DB_NAME`, `<PREFIJO>_DB_USERNAME`, `<PREFIJO>_DB_PASSWORD`  (solo ese servicio)
 *   2. `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`                                  (iguales para todos)
 *   3. Solo el nombre de la base: `auth_db`, `scheduling_db`, … (una base por servicio, como en infra/db)
 *
 * Con una sola base gestionada basta definir `DB_NAME`: los seis servicios la comparten, cada uno en
 * su propio esquema (`auth`, `scheduling`, …), que es donde sus entidades esperan las tablas.
 * `DB_HOST` y `DB_PORT` son comunes a todos.
 */
const SERVICES = [
  { name: 'auth-service', prefix: 'AUTH', schema: 'auth', defaultDb: 'auth_db', port: 3001 },
  { name: 'clients-pets-service', prefix: 'CLIENTS_PETS', schema: 'clients_pets', defaultDb: 'clients_pets_db', port: 3002 },
  { name: 'clinical-records-service', prefix: 'CLINICAL', schema: 'clinical', defaultDb: 'clinical_db', port: 3003 },
  { name: 'scheduling-service', prefix: 'SCHEDULING', schema: 'scheduling', defaultDb: 'scheduling_db', port: 3004 },
  { name: 'notifications-service', prefix: 'NOTIFICATIONS', schema: 'notifications', defaultDb: 'notifications_db', port: 3005 },
  { name: 'clinic-catalog-service', prefix: 'CATALOG', schema: 'catalog', defaultDb: 'catalog_db', port: 3006 },
];

/** Datos de conexión de un servicio según las variables de entorno. */
function dbSettings(service, env = process.env) {
  const pick = (suffix, fallback) => env[`${service.prefix}_DB_${suffix}`] || env[`DB_${suffix}`] || fallback;

  return {
    host: env.DB_HOST,
    port: Number(env.DB_PORT || 5432),
    database: pick('NAME', service.defaultDb),
    user: pick('USERNAME'),
    password: pick('PASSWORD'),
    schema: service.schema,
  };
}

module.exports = { SERVICES, dbSettings };
