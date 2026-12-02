# Despliegue (M5)

El sistema se publica en **Kubero UCT** (`kubero.inf.uct.cl`, [documentación del curso](https://benjaminespinozafk.github.io/kubero-uct-docs/)). Kubero solo ejecuta **imágenes de Docker ya construidas y públicas en `ghcr.io`**: no construye nada. Por eso hay dos imágenes y un flujo de GitHub Actions que las publica.

| App en Kubero | Imagen | Puerto | Qué es |
|---|---|---|---|
| **Backend** | `ghcr.io/<dueño>/vetconecta-backend` | 3000 | API Gateway + 6 microservicios, juntos en un contenedor con PM2 (Diseño §14) |
| **Panel web** | `ghcr.io/<dueño>/vetconecta-frontend` | 8080 | React + Vite compilado, servido por nginx |
| **Base de datos** | complemento PostgreSQL de la app del backend | 5432 (interno) | Una base compartida, un esquema por servicio |

Solo el gateway recibe tráfico externo. Los microservicios escuchan en 3001 a 3006 **dentro** del contenedor.

## 1. Probarlo en local con Docker

Requiere Docker. Estos comandos levantan una base PostgreSQL 17, el backend y el panel, con el sistema de archivos de solo lectura que usa Kubero.

```bash
docker network create vetm5net
docker run -d --name vetm5-pg --network vetm5net -e POSTGRES_PASSWORD=<clave de la base> postgres:17-alpine
docker build -t vetconecta-backend .
docker build -f apps/frontend/Dockerfile --build-arg VITE_API_URL=http://localhost:3000 -t vetconecta-frontend .
```

Crea un archivo `backend.env` **fuera del repositorio** a partir de [`backend.env.example`](backend.env.example), con `DB_HOST=vetm5-pg`, `DB_USERNAME=postgres`, la clave de la base, secretos aleatorios (`openssl rand -base64 48`) y `FRONTEND_WEB_ORIGIN_URL=http://localhost:8080`. Luego:

```bash
docker run -d --name vetm5-backend --network vetm5net --env-file backend.env -p 3000:3000 --read-only --tmpfs /tmp vetconecta-backend
docker run -d --name vetm5-panel -p 8080:8080 --read-only --tmpfs /tmp vetconecta-frontend
SMOKE_PASSWORD='<el SEED_PASSWORD>' node scripts/smoke-test.js http://localhost:3000 http://localhost:8080
```

Al terminar: `docker rm -f vetm5-backend vetm5-panel vetm5-pg && docker network rm vetm5net`.

## 2. Variables

Todas están en [`backend.env.example`](backend.env.example). Las imprescindibles: `DB_HOST`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, `INTERNAL_KEY`, `CLIENTS_SERVICE_URL`, la URL del panel para CORS y `SEED_PASSWORD`. Los secretos se cargan en Kubero, nunca en el repositorio.

Los seis servicios leen los mismos nombres (`DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`), pero en un contenedor la plataforma entrega un solo valor. `ecosystem.config.js` reparte a cada servicio las suyas con la regla de [`scripts/db-config.js`](../../scripts/db-config.js): primero la variable con prefijo (`AUTH_DB_NAME`), luego la común (`DB_NAME`) y por último una base por servicio (`auth_db`, `scheduling_db`, …).

## 3. Preparación automática de la base

Al arrancar, el contenedor ejecuta [`scripts/bootstrap-db.js`](../../scripts/bootstrap-db.js): crea la base si falta y el usuario puede, y carga `infra/db/<servicio>/00-tables.sql` y `01-seed.sql` **solo si el esquema está vacío**. Es seguro en cada despliegue.

- Los scripts de `infra/db` crean las tablas sin esquemas, pero las entidades de los servicios las buscan en un esquema propio (`auth`, `scheduling`, …). El script crea el esquema y ejecuta el DDL dentro de él, sin modificar `infra/db`.
- Con **una sola base**, define `DB_NAME`: los seis servicios la comparten, cada uno en su esquema.
- Con `SEED_PASSWORD` (mínimo 10 caracteres), los usuarios de prueba usan esa contraseña. Sin ella quedan con la de desarrollo, que está en el repositorio: **no la uses en un ambiente público**.
- `BOOTSTRAP_SEED=false` crea las tablas sin datos de prueba; `BOOTSTRAP_DB=false` omite todo el paso.
- El complemento de PostgreSQL de Kubero **no usa TLS**: no definas `PGSSLMODE` (solo hace falta `require` en una base que exija SSL).
- No crea roles de base de datos: el usuario de las variables debe existir.

## 4. Publicar las imágenes

El flujo [`.github/workflows/publish-images.yml`](../../.github/workflows/publish-images.yml) construye y publica las dos imágenes. Se ejecuta a mano (Actions → *Publicar imágenes* → *Run workflow*) y en cada push a `develop` o `main`. Etiquetas: el nombre de la rama, `sha-<commit>` y `latest` en la rama principal.

1. En el repositorio (Settings → Secrets and variables → Actions → *Variables*), define **`VITE_API_URL`** con la URL HTTPS de la API, sin barra final. El panel la incorpora al compilar: no se puede cambiar después sin reconstruir la imagen. El flujo falla con un mensaje claro si falta.
2. Ejecuta el flujo. La primera vez crea los paquetes `vetconecta-backend` y `vetconecta-frontend`.
3. **Haz públicos los dos paquetes** (Packages → el paquete → *Package settings* → *Change visibility*): Kubero solo descarga imágenes públicas. Las imágenes no contienen secretos ni archivos `.env`.
4. **Opcional, reinicio automático:** crea en Kubero un token de API (Perfil → Tokens de API) y guárdalo como secret `KUBERO_TOKEN` del repositorio. Define las variables `KUBERO_PIPELINE`, `KUBERO_APP_BACKEND` y `KUBERO_APP_FRONTEND` con los nombres de Kubero. Tras publicar, el flujo llama a `GET https://kubero.inf.uct.cl/api/apps/<pipeline>/production/<app>/restart`; si faltan datos, ese paso se omite.

## 5. Crear las apps en Kubero

Según la documentación del curso (los nombres de los botones pueden variar). Las cuentas y los equipos los crea el profesor.

**App del backend**
1. Estrategia *Container Image*, imagen `ghcr.io/<dueño>/vetconecta-backend:<etiqueta>`.
2. **Puerto del contenedor: 3000.** No definas `PORT`.
3. **Tamaño del pod:** el backend usa entre 430 y 630 MiB (según el momento), así que necesita un perfil de **1 GiB o más**.
4. **Comprobación de estado** (desactivada por defecto): HTTP, ruta **`/docs-json`** (es pública; en `/` el gateway responde 401), tiempo de inicio 90 s, timeout 3 s, intervalo 10 s.
5. Variables: las de la sección 2. Deja **desactivada** la opción de CORS de Kubero: el gateway ya agrega los encabezados.
6. **Complemento → PostgreSQL** (nombre de la base, usuario y contraseña en el formulario). El host interno es `<app>-postgres`, puerto 5432: `DB_HOST=<app>-postgres`, `DB_PORT=5432`, `DB_NAME`, `DB_USERNAME` y `DB_PASSWORD`. Eliminar el complemento borra los datos; hay un botón de respaldo (`pg_dump`).
7. Dominio: un subdominio de `*.inf.uct.cl` con HTTPS activado.

**App del panel**
1. Imagen `ghcr.io/<dueño>/vetconecta-frontend:<etiqueta>`, **puerto 8080**.
2. Comprobación de estado: HTTP, ruta `/`.
3. Dominio y HTTPS, igual que el backend.

Los dos contenedores funcionan con el **sistema de archivos de solo lectura** que Kubero activa por defecto: PM2 y el gateway escriben solo en `/tmp`, y nginx usa `/tmp` para sus archivos temporales. Probado en local con `--read-only --tmpfs /tmp`.

**Orden recomendado:** elegir los dominios → definir `VITE_API_URL` → publicar las imágenes y hacerlas públicas → crear el backend con su base → crear el panel → poner la URL del panel en `FRONTEND_WEB_ORIGIN_URL` (o `CORS_ORIGIN` cuando se integre N3) y reiniciar el backend → prueba de humo.

## 6. Prueba de humo

```bash
SMOKE_PASSWORD='<SEED_PASSWORD>' node scripts/smoke-test.js https://<api> https://<panel>
```

Comprueba HTTPS, el Swagger agregado, el login de los cuatro roles, lecturas protegidas, el 401 sin token, el contacto de la clínica, el CORS hacia el panel y que el panel responda también en una ruta interna. Termina con código 1 si algo falla.

## 7. Observaciones del ambiente

- **Contacto de la clínica:** `GET /v1/catalog/clinic/contact` responde 401 sin sesión. El gateway solo exceptúa la ruta `/v1/catalog/clinic`, pero G1 la publicó como `/clinic/contact`. El botón de emergencia de Mobile (BR-11) no pide sesión.
- **Swagger:** `clients-pets-service` todavía no publica su contrato en `develop`, así que `/v1/clients` y `/v1/pets` no aparecen en `/docs`.
- **Orden de arranque:** el gateway arma el Swagger una sola vez al iniciar; `scripts/start-gateway.js` lo espera hasta que los microservicios respondan.
- **CORS:** el gateway no permite `PUT`, aunque la API tiene `PUT /v1/clinical/events/:id`. El panel aún no lo usa.
- **Firebase:** sin las tres variables `FIREBASE_*`, los avisos push no se envían.
