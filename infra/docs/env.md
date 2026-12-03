# Variables de entorno

Cada servicio valida su configuración con Joi al arrancar (`src/config/validation.schema.ts`).
Si falta una variable obligatoria o conserva el valor de ejemplo, el servicio **no arranca**.

Reglas generales:
- `.env` nunca se sube al repositorio. Solo se versiona `.env.example`, sin valores reales.
- Los valores que empiezan con `CAMBIAR_` son de ejemplo y se rechazan en `INTERNAL_KEY` y `JWT_SECRET`.
- Desarrollo y producción usan secretos distintos.
- Generar un secreto: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

## Secretos y seguridad

| Variable | Servicios | Obligatoria | Regla |
|---|---|---|---|
| `JWT_SECRET` | api-gateway, auth-service | Sí | Mínimo 32 caracteres, mismo valor en ambos, no puede ser `CAMBIAR_...` |
| `JWT_ACCESS_EXPIRES_IN` | auth-service | No | Por defecto `15m`. Formato `15m`, `1h`, `7d` |
| `JWT_REFRESH_EXPIRES_IN` | auth-service | No | Por defecto `7d` |
| `JWT_REFRESH_SECRET` | auth-service | No | Si no se define usa `JWT_SECRET`. Si se define, mismas reglas que `JWT_SECRET` |
| `INTERNAL_KEY` | auth, clients-pets, clinic-catalog, clinical-records, notifications, scheduling | Sí | Mínimo 16 caracteres, mismo valor en todos, no puede ser `CAMBIAR_...` |
| `CORS_ORIGIN` | api-gateway | Sí | Lista de orígenes separados por coma, sin barra final. Reemplaza a `FRONTEND_WEB_ORIGIN_URL` |

## Base de datos (una base por servicio)

Aplica a auth, clients-pets, clinic-catalog, clinical-records, notifications y scheduling.

| Variable | Obligatoria | Por defecto |
|---|---|---|
| `DB_HOST` | Sí | — |
| `DB_PORT` | No | 5432 |
| `DB_USERNAME` | Sí | — |
| `DB_PASSWORD` | Sí | — |
| `DB_NAME` | Sí | — |

## Comunicación entre servicios

| Variable | Servicio | Obligatoria | Por defecto |
|---|---|---|---|
| `CLIENTS_SERVICE_URL` | auth-service | Sí | — |
| `CLIENTS_SERVICE_URL` | clinical-records, scheduling | No | `http://localhost:3002` |
| `NOTIFICATIONS_SERVICE_URL` | clinical-records, scheduling | No | `http://localhost:3005` |
| `CATALOG_SERVICE_URL` | scheduling | No | `http://localhost:3006` |

## Notificaciones (notifications-service)

| Variable | Obligatoria | Por defecto |
|---|---|---|
| `NODE_ENV` | No | `development` (valores: development, production, test) |
| `REMINDER_LEAD_MINUTES` | No | 1440 |
| `REMINDER_POLL_SECONDS` | No | 300 |
| `REMINDER_MAX_ATTEMPTS` | No | 3 |
| `REMINDER_RETRY_BASE_SECONDS` | No | 30 |
| `FIREBASE_PROJECT_ID` | Solo en producción | — |
| `FIREBASE_CLIENT_EMAIL` | Solo en producción | — |
| `FIREBASE_PRIVATE_KEY` | Solo en producción | — |

Sin las tres variables de Firebase, en desarrollo el servicio usa envío simulado.
Con `NODE_ENV=production` y sin ellas, no arranca.

## Puertos

| Variable | Servicio | Por defecto |
|---|---|---|
| `PORT` | api-gateway | 3000 |
| `PORT` | auth-service | 3001 |
| `PORT` | clients-pets-service | 3002 |
| `PORT` | clinical-records-service | 3003 |
| `PORT` | scheduling-service | 3004 |
| `PORT` | notifications-service | 3005 |
| `PORT` | clinic-catalog-service | 3006 |

## Excepción conocida

`api-gateway/src/config/proxy.config.ts` lee `ORIGIN_URL`, `*_SERVICE_PORT` y `*_SERVICE_PREFIX`
directo de `process.env`, con valores por defecto. No son secretos y no están en el schema.

## Despliegue (M5)

- La imagen corre con `NODE_ENV=production`: con esa configuración, notifications-service exige las tres
  variables `FIREBASE_*` y no arranca si faltan o están vacías.
- Los valores reales se cargan en las variables de la app en Kubero (ver `infra/deploy/backend.env.example`).
  Los secretos de GitHub Actions solo los ven los workflows, no la aplicación en ejecución.
- Secretos cargados en GitHub Actions: `INTERNAL_KEY`, `JWT_SECRET`, `FIREBASE_PROJECT_ID`,
  `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`. Deben ser distintos a los de desarrollo.
