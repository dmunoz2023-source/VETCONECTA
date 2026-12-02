# VetConecta

Plataforma para clínicas veterinarias: carnet digital de las mascotas, historial clínico, agenda de citas y recordatorios.
Este repositorio contiene el **backend** (API Gateway + 6 microservicios NestJS) y el **panel web** (React) para recepción,
veterinarios y administración. La app móvil de los dueños vive en otro repositorio y consume el mismo API.

* Diseño de la arquitectura: *Diseño detallado de microservicios* (documento complementario al SRS).
* Contrato de la API: Swagger en vivo en `http://localhost:3000/docs` (ver [Documentación de la API](#documentación-de-la-api)).
* Modelo de datos: [`infra/docs/modelo-datos.md`](infra/docs/modelo-datos.md) · Trazabilidad FR → endpoint → pantalla:
  [`infra/docs/trazabilidad.md`](infra/docs/trazabilidad.md) · Guion de la demo: [`infra/docs/guion-demo.md`](infra/docs/guion-demo.md)
  · Despliegue: [`infra/deploy/README.md`](infra/deploy/README.md).

## Arquitectura

Un proceso Node.js por microservicio y un gateway delante. El gateway verifica el JWT una sola vez y enruta cada prefijo
siempre al mismo servicio. **Cada servicio tiene su propia base de datos PostgreSQL** y ningún servicio lee las tablas de otro:
si necesita un dato ajeno, lo pide por HTTP a una ruta `/internal` del servicio dueño.

| Servicio | Puerto | Prefijo público | Base de datos | Responsabilidad |
| --- | :---: | --- | --- | --- |
| `api-gateway` | 3000 | `/v1/*` | — | Verifica el JWT, enruta, agrega el Swagger, propaga `X-Request-Id` |
| `auth-service` | 3001 | `/v1/auth` | `auth_db` | Credenciales, JWT y roles |
| `clients-pets-service` | 3002 | `/v1/clients`, `/v1/pets` | `clients_pets_db` | Clientes y mascotas (edad calculada al vuelo) |
| `clinical-records-service` | 3003 | `/v1/clinical` | `clinical_db` | Eventos clínicos, carnet, historial y pautas de tratamiento |
| `scheduling-service` | 3004 | `/v1/scheduling` | `scheduling_db` | Disponibilidad, citas y calificaciones |
| `notifications-service` | 3005 | `/v1/notifications` | `notifications_db` | Dispositivos, recordatorios y avisos (hoy solo rutas `/internal`) |
| `clinic-catalog-service` | 3006 | `/v1/catalog` | `catalog_db` | Datos de la clínica, especialidades y veterinarios |
| `frontend` (panel web) | 5173 | — | — | React + Vite; habla solo con el gateway |

Roles: `owner` (dueño, app móvil), `vet`, `reception` y `admin` (panel web). Cada endpoint declara qué roles lo pueden invocar.

## Requisitos

* **Node.js 24** y npm (el proyecto es un monorepo de npm workspaces).
* **PostgreSQL 17 o superior**, instalado de forma nativa. Se necesita un usuario con permiso para crear bases y esquemas
  (por ejemplo `postgres`).
* Para compilar `bcrypt` (dependencia de auth) hace falta conexión a internet en el `npm ci`, o las herramientas de compilación
  de Node (`node-gyp`, Python y un compilador de C++).

## Instalación

Todos los comandos se ejecutan **desde la raíz del repositorio**. Nunca se corre `npm install` dentro de un servicio.

**1. Dependencias** de todos los workspaces (backend, frontend y `libs/shared`):

```bash
npm ci
```

**2. Variables de entorno.** Cada servicio trae su `.env.example`; se copia a `.env`:

```bash
for d in apps/backend/*/ apps/frontend/; do [ -f "$d.env.example" ] && cp -n "$d.env.example" "$d.env"; done
```

En los `.env` de los **seis microservicios** (`apps/backend/*-service/.env`) completa `DB_USERNAME` y `DB_PASSWORD`, que vienen
vacíos. En desarrollo local usa el usuario de PostgreSQL con el que te conectas (por ejemplo `postgres` y su contraseña), el mismo
en los seis. `DB_HOST`, `DB_PORT` (5432) y `DB_NAME` ya traen su valor. El gateway y el panel no necesitan cambios.
Atajo para los seis:

```bash
for d in apps/backend/*-service/; do
  sed -i.bak 's/^DB_USERNAME=.*/DB_USERNAME=postgres/; s/^DB_PASSWORD=.*/DB_PASSWORD=<clave de postgres>/' "$d.env" && rm "$d.env.bak"
done
```

**3. Base de datos.** Un solo comando crea las seis bases, el esquema de cada servicio, las tablas y los datos de prueba
(usa las mismas credenciales del paso anterior; el script no lee los `.env`, por eso van en el comando):

```bash
# bash
DB_HOST=localhost DB_PORT=5432 DB_USERNAME=postgres DB_PASSWORD=<clave de postgres> node scripts/bootstrap-db.js
```

```powershell
# PowerShell
$env:DB_HOST='localhost'; $env:DB_PORT='5432'; $env:DB_USERNAME='postgres'; $env:DB_PASSWORD='<clave de postgres>'
node scripts/bootstrap-db.js
```

El script es idempotente: si el esquema de un servicio ya tiene tablas, no lo toca. Cada `00-tables.sql` crea el esquema de su
servicio (`auth`, `scheduling`, ...), que es donde las entidades de los servicios buscan sus tablas. Los detalles y la alternativa
con `psql` están en [`infra/db/README.md`](infra/db/README.md). (`infra/db/00-databases.sql` es opcional: crea además un rol por
servicio.)

**4. Levantar el sistema.** En este orden y en terminales distintas:

```bash
npm run dev:microservices     # los seis microservicios; espera a ver "Nest application successfully started" seis veces (~1 min)
npm run dev:gateway           # DESPUÉS de los microservicios (ver nota)
npm run dev:frontend          # panel en http://localhost:5173
```

> **El gateway va después.** Arma el Swagger agregado **una sola vez** al arrancar: si los servicios aún no responden, `/docs`
> queda vacío y hay que reiniciar el gateway. En el despliegue, `scripts/start-gateway.js` espera a los servicios por ti.

> **Problema conocido de `develop` (M3), sin resolver en este PR:** en una instalación limpia con `npm ci`, `auth-service` no arranca
> y muestra `Nest can't resolve dependencies of the ThrottlerGuard (... Reflector ...)`. `@nestjs/throttler` queda instalado en la raíz
> y usa `@nestjs/core` 12, mientras que `auth-service` usa la 10, así que el `Reflector` no coincide. Mientras no se alineen las
> versiones, el login no funciona. Los otros cinco servicios sí arrancan.

**5. Comprobar.** Debe responder 200 con un `accessToken` y un `refreshToken`:

```bash
curl -X POST http://localhost:3000/v1/auth/login -H 'Content-Type: application/json' \
  -d '{"identifier":"veterinario@vetconecta.cl","password":"Vetconecta2026!"}'
```

El login y el registro admiten **5 intentos por minuto por IP** (el sexto responde 429 «Too Many Requests») y el refresh, 10: al
probar varios usuarios seguidos, espera un minuto.

Para trabajar en un solo servicio: `npm run start:dev --workspace=apps/backend/<servicio>`. Para agregar una librería a un
servicio: `npm install <paquete> --workspace=apps/backend/<servicio>` (siempre desde la raíz).

## Variables de entorno

Cada servicio tiene su `.env.example`. Los `.env` reales están en `.gitignore` y **nunca** se suben.

| Variable | Qué es | Quién la usa |
| --- | --- | --- |
| `PORT` | Puerto fijo del servicio (3000 a 3006) | todos |
| `DB_HOST`, `DB_PORT` | Servidor de PostgreSQL | los 6 microservicios |
| `DB_USERNAME`, `DB_PASSWORD` | Usuario y contraseña de **su** base. Vienen vacíos: en local, el usuario de PostgreSQL (ver Instalación, paso 2) | los 6 microservicios |
| `DB_NAME` | Nombre de su base (`auth_db`, `scheduling_db`, ...) | los 6 microservicios |
| `JWT_SECRET` | Secreto de firma del JWT. **Debe ser el mismo** en `auth-service` y en el gateway | auth, gateway, clinical, notifications |
| `INTERNAL_KEY` / `INTERNAL_API_KEY` | Secreto compartido que protege las rutas `/internal` (cabecera `X-Internal-Key`) | todos |
| `CLIENTS_SERVICE_URL`, `CATALOG_SERVICE_URL`, `NOTIFICATIONS_SERVICE_URL` | URLs de los servicios a los que se llama internamente (por defecto `localhost` con su puerto) | auth, scheduling |
| `*_SERVICE_PORT`, `*_SERVICE_PREFIX`, `ORIGIN_URL` | Destinos del enrutamiento 1:1 | gateway |
| `FRONTEND_WEB_ORIGIN_URL`, `FRONTEND_MOVILE_ORIGIN_URL` | Orígenes permitidos por CORS | gateway |
| `VITE_API_URL` | URL base del gateway, sin `/v1` ni barra final (por defecto `http://localhost:3000`) | frontend |

Variables de la preparación de la base y del despliegue (`SEED_PASSWORD`, `BOOTSTRAP_DB`, `BOOTSTRAP_SEED`, `DB_ADMIN_USERNAME`,
`DB_ADMIN_PASSWORD`, `PGSSLMODE`, prefijos `AUTH_DB_*`, ...) están en [`infra/deploy/backend.env.example`](infra/deploy/backend.env.example).

## Usuarios de prueba por rol

El seed crea estas cuentas. **La contraseña de todas es `Vetconecta2026!`** (si se define `SEED_PASSWORD` al preparar la base,
se usa esa).

| Rol | Correo | Qué permite probar |
| --- | --- | --- |
| `admin` | `admin@vetconecta.cl` | Todo lo de recepción, más baja de mascotas y gestión de especialidades |
| `vet` | `veterinario@vetconecta.cl` | Eventos clínicos, historial, marcar citas como realizadas |
| `reception` | `recepcion@vetconecta.cl` | Clientes, mascotas, disponibilidad y agenda |
| `owner` | `dueno1@vetconecta.cl` | Dueño con 2 mascotas (Polo y Luna); sus datos y su carnet |
| `owner` | `dueno2@vetconecta.cl` | Dueño con 2 mascotas (Rex y Misu); sirve para comprobar que no ve lo del otro dueño (BR-8) |

El panel web es para `vet`, `reception` y `admin`. Las cuentas `owner` se usan desde la app móvil. El login acepta el
**correo o el RUT** (por ejemplo `12.345.678-9` para `dueno1`) y devuelve un `accessToken` de 15 minutos y un `refreshToken` de 7 días.

## Cómo correr las pruebas

```bash
npm test                                   # todas las pruebas unitarias (backend y frontend)
npm test --workspace=apps/backend/auth-service
npm test --workspace=apps/frontend         # Vitest + React Testing Library
npm run lint --workspaces --if-present     # lint
npm run build --workspaces --if-present    # compila todo (lo mismo que hace el CI)
```

Las pruebas de integración de `scheduling-service` (reserva concurrente de citas, BR-5) usan una base de datos real y tienen
sus propios pasos en [`apps/backend/scheduling-service/test/README.md`](apps/backend/scheduling-service/test/README.md).
El CI (`.github/workflows/ci.yml`) corre lint, build y test en cada pull request hacia `develop` o `main`.

## Documentación de la API

* **Swagger UI:** `http://localhost:3000/docs` (con el gateway levantado **después** de los servicios). Junta el contrato de los
  servicios en un solo documento: 48 operaciones públicas (33 rutas) de auth, clients-pets, clinical, scheduling y catalog. El JSON está en
  `http://localhost:3000/docs-json`.
* Cada servicio publica además su propio contrato en `http://localhost:<puerto>/docs-json`, **salvo `notifications-service`**,
  que hoy solo tiene rutas `/internal` (no públicas) y no publica contrato. Si un servicio está apagado, el gateway lo omite.
* Para probar endpoints protegidos: hacer `POST /v1/auth/login` con `{ "identifier": "veterinario@vetconecta.cl", "password": "Vetconecta2026!" }`,
  copiar el `accessToken` de la respuesta y usar el botón **Authorize** de Swagger.
* Cada endpoint documenta sus roles, los códigos de error que puede devolver y un ejemplo de respuesta (y de cuerpo cuando
  recibe uno), con datos del seed.
* `infra/docs/openapi/openapi.yaml` se **regenera automáticamente** cada vez que arranca el gateway; no se edita a mano.
* Formato de error común a todos los servicios: `{ statusCode, error, message, details?, path, requestId, timestamp }`, donde
  `error` es un código estable (`VALIDATION_ERROR`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, ...). Detalle de endpoints, roles y
  estado de cada uno en [`infra/docs/trazabilidad.md`](infra/docs/trazabilidad.md).

## Despliegue

El MVP se publica en **Kubero UCT** (`kubero.inf.uct.cl`), que solo ejecuta imágenes de Docker públicas en `ghcr.io`. Hay dos
imágenes: el **backend** (gateway + 6 microservicios en un contenedor, administrados por **PM2** con
[`ecosystem.config.js`](ecosystem.config.js), que reinicia cualquier proceso que caiga) y el **panel** (React compilado y servido
por nginx). La base es el complemento de PostgreSQL de Kubero: una sola base, un esquema por servicio.

Al arrancar, el contenedor ejecuta `scripts/bootstrap-db.js`, que prepara la base como en la instalación local (solo si está
vacía). Solo el gateway recibe tráfico externo. Pasos completos, variables, publicación de las imágenes
(`.github/workflows/publish-images.yml`), creación de las apps en Kubero y la prueba de humo (`scripts/smoke-test.js`) en
[`infra/deploy/README.md`](infra/deploy/README.md).

**Puertos:** los microservicios no fijan una interfaz (`app.listen(puerto)`), así que escuchan en **todas** las interfaces de la
máquina, no solo en la local. Dentro del contenedor de Kubero no es un problema porque solo se publica el 3000; en un servidor
propio hay que cerrar los puertos 3001 a 3006 con el firewall (o con Nginx delante) para que nadie salte el gateway ni llame a
una ruta `/internal` desde fuera.

| | URL |
| --- | --- |
| API (gateway) | https://api-vetconecta.inf.uct.cl/ · Swagger en [`/docs`](https://api-vetconecta.inf.uct.cl/docs) |
| Panel web | https://vetconecta.inf.uct.cl/ |

**Estado (2 de diciembre de 2026):** ambas URLs responden por HTTPS y el CORS del gateway permite el origen del panel. El
Swagger desplegado **todavía no coincide con el de este repositorio**: la imagen se construyó con un `develop` anterior y publica
31 operaciones, sin clients-pets (`/v1/clients` y `/v1/pets`), cuyo contrato empieza a publicarse con este cambio, y sin lo que
entró después (refresh y logout, edición de datos del dueño). Al publicar de nuevo las imágenes con esta rama integrada debe
tener 48 operaciones. La contraseña de los usuarios de prueba del ambiente desplegado es la de `SEED_PASSWORD`, no la de desarrollo.

## Estructura del repositorio

```
apps/
├─ backend/
│  ├─ api-gateway/            proxy, validación del JWT y Swagger agregado
│  └─ <servicio>-service/     src/modules/<dominio>/{controllers,services,repositories,entities,dto}
├─ frontend/                  panel web (React + Vite + TypeScript)
infra/
├─ db/                        00-databases.sql y una carpeta por servicio con 00-tables.sql y 01-seed.sql
│  └─ optimization/           seed de volumen, índices y mediciones EXPLAIN ANALYZE (M2)
├─ deploy/                    guía de despliegue en Kubero y variables de ejemplo (M5)
└─ docs/                      modelo de datos, trazabilidad, guion de demo y openapi generado
libs/shared/                  guards, filtros, decoradores y tipos comunes a los servicios
scripts/                      bootstrap-db.js (prepara la base), start-gateway.js, smoke-test.js
ecosystem.config.js           procesos de PM2 · Dockerfile: imagen del backend
```

Cada servicio sigue las capas **controller → service → repository**. Reglas del monorepo y de los servicios en
[`apps/backend/README.md`](apps/backend/README.md).

## Flujo de trabajo

Ramas `feat/<tarea>-<descripcion>` desde `develop`, commits pequeños con prefijo `tipo(ámbito): [Tarea] ...` y pull request
hacia `develop`. `main` solo recibe lo que está estable.
