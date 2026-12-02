/**
 * [M5] Prepara las bases de datos antes de arrancar los servicios (las "migraciones automáticas" de M5).
 *
 * Para cada servicio: se conecta a su base (la crea si no existe y el usuario tiene permiso), y si su
 * esquema todavía no tiene tablas, ejecuta `infra/db/<servicio>/00-tables.sql` y `01-seed.sql` dentro de una
 * transacción. Si el esquema ya tiene tablas, no toca nada: se puede ejecutar en cada despliegue.
 *
 * Los scripts crean las tablas "sin esquemas", pero las entidades de los servicios las buscan en un esquema
 * propio (`auth`, `scheduling`, …). Por eso aquí se crea el esquema y se ejecuta el DDL con ese esquema como
 * `search_path`, sin modificar los archivos de `infra/db`.
 *
 * Variables (además de las de conexión de scripts/db-config.js: DB_HOST, DB_PORT, DB_NAME, DB_USERNAME, …):
 *   BOOTSTRAP_DB          "false" para saltarse todo este paso.
 *   BOOTSTRAP_SEED        "false" para crear las tablas sin los datos de prueba.
 *   SEED_PASSWORD         contraseña (mínimo 10 caracteres) de los usuarios de prueba. Sin ella quedan con la de
 *                         desarrollo, que está en el repositorio: no usarla en un ambiente público.
 *   DB_ADMIN_USERNAME / DB_ADMIN_PASSWORD   usuario con permiso para crear bases y esquemas (por defecto, el mismo
 *                         de cada servicio).
 *   DB_ADMIN_DATABASE     base desde la que se crean las demás (por defecto `postgres`).
 *   PGSSLMODE             "require" si la base gestionada exige SSL (lo leen la librería `pg` y los servicios).
 *
 * No crea roles de base de datos: los usuarios de las variables deben existir.
 */
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { SERVICES, dbSettings } = require('./db-config');

const DB_DIR = path.join(__dirname, '..', 'infra', 'db');
/** Hash bcrypt de la contraseña de desarrollo que traen los usuarios de prueba de auth-service. */
const DEV_PASSWORD_HASH = '$2b$10$mlrjGSw/nVwnVv6aOvw/4O2sdShcfqZbjSq6ZFmNQZwz/8arsc1Ji';
/** Extensiones que piden los DDL. Se crean en `public` para que todos los esquemas las vean. */
const EXTENSIONS = ['pgcrypto', 'citext'];
const MIN_SEED_PASSWORD_LENGTH = 10;

const log = (message) => console.log(`[bootstrap-db] ${message}`);
const quote = (identifier) => `"${String(identifier).replace(/"/g, '""')}"`;

function adminCredentials(settings) {
  return {
    host: settings.host,
    port: settings.port,
    user: process.env.DB_ADMIN_USERNAME || settings.user,
    password: process.env.DB_ADMIN_PASSWORD || settings.password,
  };
}

async function connect(credentials, database) {
  const client = new Client({ ...credentials, database });
  await client.connect();
  return client;
}

/** Conecta a la base del servicio; si no existe, intenta crearla desde la base de mantenimiento. */
async function connectCreatingIfMissing(settings, service) {
  const credentials = adminCredentials(settings);

  try {
    return await connect(credentials, settings.database);
  } catch (error) {
    if (error.code !== '3D000') throw error; // 3D000: la base no existe
  }

  const maintenance = await connect(credentials, process.env.DB_ADMIN_DATABASE || 'postgres');
  try {
    await maintenance.query(`CREATE DATABASE ${quote(settings.database)}`);
    log(`${service.name}: base "${settings.database}" creada.`);
  } catch (error) {
    if (error.code !== '42P04') {
      // 42P04: otro servicio la acaba de crear
      throw new Error(
        `${service.name}: no se pudo crear la base "${settings.database}" (${error.message}). ` +
          'Créala en la plataforma o define DB_ADMIN_USERNAME y DB_ADMIN_PASSWORD con un usuario que pueda crearla.',
      );
    }
  } finally {
    await maintenance.end();
  }
  return connect(credentials, settings.database);
}

async function seedFor(service) {
  const seed = fs.readFileSync(path.join(DB_DIR, service.name, '01-seed.sql'), 'utf8');
  if (service.name !== 'auth-service') return seed;

  const password = process.env.SEED_PASSWORD;
  if (!password) {
    log('AVISO: los usuarios de prueba usan la contraseña de desarrollo, que está en el repositorio. Define SEED_PASSWORD en un ambiente público.');
    return seed;
  }
  if (password.length < MIN_SEED_PASSWORD_LENGTH) {
    throw new Error(`SEED_PASSWORD debe tener al menos ${MIN_SEED_PASSWORD_LENGTH} caracteres.`);
  }
  if (!seed.includes(DEV_PASSWORD_HASH)) {
    throw new Error('No se encontró el hash de desarrollo en el seed de auth-service: revisa scripts/bootstrap-db.js.');
  }

  const bcrypt = require('bcrypt');
  const hash = await bcrypt.hash(password, 10);
  log('Usuarios de prueba: se usa la contraseña de SEED_PASSWORD.');
  return seed.split(DEV_PASSWORD_HASH).join(hash);
}

async function initService(service) {
  const settings = dbSettings(service);
  if (!settings.host || !settings.user) {
    throw new Error(`${service.name}: faltan DB_HOST o el usuario de la base (DB_USERNAME o ${service.prefix}_DB_USERNAME).`);
  }

  const client = await connectCreatingIfMissing(settings, service);
  try {
    const { rowCount } = await client.query(
      'SELECT 1 FROM information_schema.tables WHERE table_schema = $1 LIMIT 1',
      [service.schema],
    );
    if (rowCount > 0) {
      log(`${service.name}: el esquema "${service.schema}" ya tiene tablas, no se toca.`);
      return;
    }

    const ddl = fs.readFileSync(path.join(DB_DIR, service.name, '00-tables.sql'), 'utf8');
    const withSeed = process.env.BOOTSTRAP_SEED !== 'false';
    const seed = withSeed ? await seedFor(service) : null;

    await client.query('BEGIN');
    try {
      for (const extension of EXTENSIONS) {
        await client.query(`CREATE EXTENSION IF NOT EXISTS ${extension} SCHEMA public`);
      }
      await client.query(`CREATE SCHEMA IF NOT EXISTS ${quote(service.schema)}`);
      await client.query(`SET LOCAL search_path TO ${quote(service.schema)}, public`);
      await client.query(ddl);
      if (seed) await client.query(seed);

      const admin = adminCredentials(settings).user;
      if (settings.user !== admin) {
        const schema = quote(service.schema);
        const user = quote(settings.user);
        await client.query(
          `GRANT USAGE ON SCHEMA ${schema} TO ${user};` +
            `GRANT ALL ON ALL TABLES IN SCHEMA ${schema} TO ${user};` +
            `GRANT ALL ON ALL SEQUENCES IN SCHEMA ${schema} TO ${user};`,
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
    log(`${service.name}: esquema "${service.schema}" creado en "${settings.database}"${withSeed ? ' con datos de prueba' : ''}.`);
  } finally {
    await client.end();
  }
}

async function main() {
  if (process.env.BOOTSTRAP_DB === 'false') {
    log('BOOTSTRAP_DB=false: no se prepara la base de datos.');
    return;
  }
  // Uno por uno: varios servicios pueden compartir la misma base.
  for (const service of SERVICES) {
    await initService(service);
  }
  log('Bases de datos listas.');
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`[bootstrap-db] ERROR: ${error.message}`);
    process.exit(1);
  });
}

module.exports = { initService };
