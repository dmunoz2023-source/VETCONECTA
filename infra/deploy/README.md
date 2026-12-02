# Despliegue (M5)

El sistema se publica en dos partes:

| Parte | Qué es | Dónde |
|---|---|---|
| **Backend** | API Gateway + los 6 microservicios, juntos en un solo contenedor con PM2 (Diseño de microservicios §14) | Una plataforma que corra contenedores, junto a un PostgreSQL gestionado |
| **Panel web** | React + Vite, sitio estático | Vercel |

Solo el gateway recibe tráfico externo. Los microservicios escuchan en 3001 a 3006 **dentro** del contenedor.

## 1. Probarlo en local con Docker

Requiere Docker. Estos comandos levantan una base PostgreSQL 17 y el backend, igual que en la nube.

```bash
docker network create vetm5net
docker run -d --name vetm5-pg --network vetm5net -e POSTGRES_PASSWORD=<clave de la base> postgres:17-alpine
docker build -t vetconecta-backend .
```

Crea un archivo `backend.env` **fuera del repositorio** a partir de [`backend.env.example`](backend.env.example), con `DB_HOST=vetm5-pg`, `DB_USERNAME=postgres`, la clave de la base y secretos aleatorios (`openssl rand -base64 48`). Luego:

```bash
docker run -d --name vetm5-backend --network vetm5net --env-file backend.env -p 3000:3000 vetconecta-backend
SMOKE_PASSWORD='<el SEED_PASSWORD>' node scripts/smoke-test.js http://localhost:3000
```

Al terminar: `docker rm -f vetm5-backend vetm5-pg && docker network rm vetm5net`.

## 2. Variables

Todas están en [`backend.env.example`](backend.env.example). Las imprescindibles: `DB_HOST`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, `INTERNAL_KEY`, `CLIENTS_SERVICE_URL`, la URL del panel para CORS y `SEED_PASSWORD`. Los secretos se cargan en la plataforma, nunca en el repositorio.

Los seis servicios leen los mismos nombres (`DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`), pero en un contenedor la plataforma entrega un solo valor. `ecosystem.config.js` reparte a cada servicio las suyas con la regla de [`scripts/db-config.js`](../../scripts/db-config.js): primero la variable con prefijo (`AUTH_DB_NAME`), luego la común (`DB_NAME`) y por último una base por servicio (`auth_db`, `scheduling_db`, …).

## 3. Preparación automática de la base

Al arrancar, el contenedor ejecuta [`scripts/bootstrap-db.js`](../../scripts/bootstrap-db.js): crea la base si falta y el usuario puede, y carga `infra/db/<servicio>/00-tables.sql` y `01-seed.sql` **solo si el esquema está vacío**. Es seguro en cada despliegue.

- Los scripts de `infra/db` crean las tablas sin esquemas, pero las entidades de los servicios las buscan en un esquema propio (`auth`, `scheduling`, …). El script crea el esquema y ejecuta el DDL dentro de él, sin modificar `infra/db`.
- Con **una sola base gestionada**, define `DB_NAME`: los seis servicios la comparten, cada uno en su esquema.
- Con `SEED_PASSWORD` (mínimo 10 caracteres), los usuarios de prueba usan esa contraseña. Sin ella quedan con la de desarrollo, que está en el repositorio: **no la uses en un ambiente público**.
- `BOOTSTRAP_SEED=false` crea las tablas sin datos de prueba; `BOOTSTRAP_DB=false` omite todo el paso.
- Si la base gestionada exige SSL, define `PGSSLMODE=require`.
- No crea roles de base de datos: los usuarios de las variables deben existir.

## 4. Desplegar el backend

1. Crea el PostgreSQL gestionado y anota el host, el puerto, el usuario, la clave y el nombre de la base.
2. Crea un servicio a partir del `Dockerfile` de la raíz del repositorio (rama `main` o la que corresponda).
3. Carga las variables de la sección 2 como secretos de la plataforma. **No definas `PORT`**: lo pone la plataforma.
4. Configura el chequeo de salud en la ruta `/docs-json` (es pública; el resto del gateway exige JWT).
5. Comprueba que la plataforma entregue una URL con HTTPS y que sea estable.
6. Elige un plan con **al menos 1 GB de memoria**: los 7 procesos usan unos 630 MiB en reposo.

## 5. Desplegar el panel en Vercel

1. Importa el proyecto con **Root Directory** `apps/frontend`. Vercel detecta Vite; la salida es `dist`.
2. Define la variable `VITE_API_URL` con la URL HTTPS de la API, sin barra final, y vuelve a desplegar. Se aplica al compilar.
3. [`apps/frontend/vercel.json`](../../apps/frontend/vercel.json) redirige todas las rutas a `index.html`, porque el panel usa `BrowserRouter`.
4. Vuelve al backend y pon la URL del panel en la variable de CORS (`FRONTEND_WEB_ORIGIN_URL`, o `CORS_ORIGIN` cuando se integre N3). Reinicia el servicio.
5. Si el repositorio es de otra cuenta y Vercel no permite vincularlo, se puede desplegar con la CLI: `vercel --prod` dentro de `apps/frontend`.

## 6. Prueba de humo

```bash
SMOKE_PASSWORD='<SEED_PASSWORD>' node scripts/smoke-test.js https://<api> https://<panel>
```

Comprueba HTTPS, el Swagger agregado, el login de los cuatro roles, lecturas protegidas, el 401 sin token, el contacto de la clínica y el CORS hacia el panel. Termina con código 1 si algo falla.

## 7. Observaciones del ambiente

- **Contacto de la clínica:** `GET /v1/catalog/clinic/contact` responde 401 sin sesión. El gateway solo exceptúa la ruta `/v1/catalog/clinic`, pero G1 la publicó como `/clinic/contact`. El botón de emergencia de Mobile (BR-11) no pide sesión.
- **Swagger:** `clients-pets-service` todavía no publica su contrato en `develop`, así que `/v1/clients` y `/v1/pets` no aparecen en `/docs`.
- **Orden de arranque:** el gateway arma el Swagger una sola vez al iniciar; `scripts/start-gateway.js` lo espera hasta que los microservicios respondan.
- **CORS:** el gateway no permite `PUT`, aunque la API tiene `PUT /v1/clinical/events/:id`. El panel aún no lo usa.
- **Firebase:** sin las tres variables `FIREBASE_*`, los avisos push no se envían.
