# Matriz de Permisos Endpoint × Rol y Endurecimiento de Seguridad (M3)

Documento de verificación de seguridad para **VetConecta** conforme a **NFR-3**, **BR-8**, **BR-14** y **BR-15**.

---

## 1. Arquitectura de Seguridad Perimetral (API Gateway `:3000`)

1. **Bloqueo de rutas internas (`BlockInternalMiddleware`)**: Toda URL que contenga `/internal` (insensible a mayúsculas/minúsculas) es rechazada en el Gateway con `403 FORBIDDEN_RESOURCE`.
2. **Validación de JWT (`JwtAuthGuard`)**:
   - Limpia en **toda** solicitud (pública o protegida) las cabeceras de identidad/internas enviadas por el cliente: `x-user-id`, `x-user-role`, `x-user-email`, `x-client-id`, `x-internal-key` (anti-spoofing).
   - Solo exime de `Authorization: Bearer <accessToken>` a las rutas públicas explícitas (`POST /v1/auth/login`, `POST /v1/auth/register`, `POST /v1/auth/refresh`, `GET /v1/catalog/clinic/contact` y prefijos `/docs`, `/docs-json`).
   - Rechaza tokens con `type: 'refresh'` usados como `Bearer` de acceso.
   - Reinyecta `x-user-id`, `x-user-role`, `x-user-email` y (cuando `role === 'owner'`) `x-client-id` verificados desde la firma del JWT.
3. **Cabeceras HTTP y CORS (`main.ts` + `cors.config.ts`)**:
   - `helmet({ contentSecurityPolicy: false })` habilitado globalmente en el Gateway.
   - CORS restringido a los orígenes configurados en `CORS_ORIGIN` (o `PANEL_URL` / `FRONTEND_WEB_ORIGIN_URL` + `FRONTEND_MOBILE_ORIGIN_URL` / `FRONTEND_MOVILE_ORIGIN_URL`), prohibiendo explícitamente el comodín `'*'`. Las peticiones nativas móviles sin cabecera `Origin` siguen permitidas.
4. **Validación global (`ValidationPipe`)**: Los **7 servicios** (Gateway y 6 microservicios) aplican `new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
5. **Protección de fuerza bruta (`@nestjs/throttler`) y contraseñas (`bcrypt`)**:
   - `POST /v1/auth/login`: 5 intentos / 60 s por IP (`trust proxy = 1`, `xfwd = true` en Gateway).
   - `POST /v1/auth/register`: 5 intentos / 60 s por IP.
   - `POST /v1/auth/refresh`: 10 solicitudes / 60 s por IP.
   - Hashing de contraseñas con `bcrypt` factor de costo `12`.

---

## 2. Matriz Completa Endpoint × Rol (BR-14 y BR-8)

### 2.1 `auth-service` (`/v1/auth`)

| Método | Ruta | Gateway | Guardas en Microservicio | `owner` | `vet` | `reception` | `admin` | Propiedad / Regla |
|:------:|------|:-------:|--------------------------|:-------:|:-----:|:-----------:|:-------:|-------------------|
| `POST` | `/v1/auth/register` | Pública | `ThrottlerGuard` (5/60s) | Público | Público | Público | Público | Crea siempre rol `owner` (FR-1) |
| `POST` | `/v1/auth/login` | Pública | `ThrottlerGuard` (5/60s) | Público | Público | Público | Público | Emite `accessToken` (15m) + `refreshToken` (7d) (FR-1, FR-13) |
| `POST` | `/v1/auth/refresh` | Pública | `ThrottlerGuard` (10/60s) | Público | Público | Público | Público | Rotación de un solo uso sobre `auth.refresh_tokens` (NFR-3) |
| `POST` | `/v1/auth/logout` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí | Sí | Sí | Sí | Revoca refresh token(s) de `user.sub` |
| `GET` | `/v1/auth/me` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí | Sí | Sí | Sí | Devuelve identidad propia (`user.sub`) |
| `PATCH` | `/v1/auth/password` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí | Sí | Sí | Sí | Cambia contraseña de `user.sub` y revoca sesiones |
| `DELETE` | `/v1/auth/users/:id` | JWT | `JwtHeadersGuard`, `RolesGuard` | No (403) | No (403) | No (403) | Sí | Baja lógica (`status = suspended`), revoca sesiones; prohíbe autosuspensión (`BR-14`, `X4`) |
| `PATCH` | `/internal/auth/users/:userId/email` | Bloqueada (403) | `InternalKeyGuard` | — | — | — | — | Sincronización inter-servicio de correo (`X-Internal-Key`, `K3`) |
| `PUT` | `/internal/auth/users/:userId/password` | Bloqueada (403) | `InternalKeyGuard` | — | — | — | — | Cambio de contraseña con bcrypt 12 y revocación de refresh tokens (`X-Internal-Key`, `K3`) |

### 2.2 `clients-pets-service` (`/v1/clients`, `/v1/pets`, `/internal/*`)

| Método | Ruta | Gateway | Guardas en Microservicio | `owner` | `vet` | `reception` | `admin` | Propiedad / Regla |
|:------:|------|:-------:|--------------------------|:-------:|:-----:|:-----------:|:-------:|-------------------|
| `GET` | `/v1/clients` | JWT | `JwtHeadersGuard`, `RolesGuard` | No (403) | Sí | Sí | Sí | FR-5, BR-14 |
| `POST` | `/v1/clients` | JWT | `JwtHeadersGuard`, `RolesGuard` | No (403) | No (403) | Sí | Sí | FR-5, BR-14 |
| `GET` | `/v1/clients/me` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí | No (403) | No (403) | No (403) | Resuelve `clientId` desde JWT (`BR-8`) |
| `PUT` | `/v1/clients/me` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí | No (403) | No (403) | No (403) | Solo `email` y `phone` propios; unicidad correo (`409`); bloquea `rut`/otros (`403`, `FR-14`, `BR-15`) |
| `PATCH` | `/v1/clients/me` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí | No (403) | No (403) | No (403) | Alias compatible de `PUT /v1/clients/me` (`FR-14`, `BR-15`) |
| `PUT` | `/v1/clients/me/password` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí | No (403) | No (403) | No (403) | Verifica clave actual, bcrypt 12 y revoca refresh tokens (`FR-14`, `K3`) |
| `GET` | `/v1/clients/me/pets` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí | No (403) | No (403) | No (403) | Solo mascotas activas de `clientId` (`BR-8`, `BR-12`) |
| `GET` | `/v1/clients/:id` | JWT | `JwtHeadersGuard`, `RolesGuard` | No (403) | Sí | Sí | Sí | FR-5, BR-14 |
| `PUT` | `/v1/clients/:id` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí (propio) | No (403) | No (403) | No (403) | Valida `:id === user.clientId` (`403` si ajeno); solo `email` y `phone` (`FR-14`, `BR-15`) |
| `PATCH` | `/v1/clients/:id` | JWT | `JwtHeadersGuard`, `RolesGuard` | No (403) | No (403) | Sí | Sí | FR-5, BR-14 |
| `GET` | `/v1/pets/:id` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí (propia) | Sí | Sí | Sí | Si `owner`, valida `pet.clientId === clientId` -> `403` si ajena (`BR-8`) |
| `POST` | `/v1/pets` | JWT | `JwtHeadersGuard`, `RolesGuard` | No (403) | No (403) | Sí | Sí | FR-5, BR-1 |
| `PATCH` | `/v1/pets/:id` | JWT | `JwtHeadersGuard`, `RolesGuard` | No (403) | Sí | Sí | Sí | FR-5, BR-14 |
| `DELETE` | `/v1/pets/:id` | JWT | `JwtHeadersGuard`, `RolesGuard` | No (403) | No (403) | No (403) | Sí | Baja lógica (`BR-9`, `BR-14`) |
| `GET` | `/internal/clients/by-rut/:rut` | Bloqueada (403) | `InternalKeyGuard` | — | — | — | — | Solo inter-servicio (`X-Internal-Key`) |
| `GET` | `/internal/clients/by-user/:userId` | Bloqueada (403) | `InternalKeyGuard` | — | — | — | — | Solo inter-servicio (`X-Internal-Key`) |
| `GET` | `/internal/pets/:id` | Bloqueada (403) | `InternalKeyGuard` | — | — | — | — | Solo inter-servicio (`X-Internal-Key`) |
| `GET` | `/internal/pets/:id/owner/:userId` | Bloqueada (403) | `InternalKeyGuard` | — | — | — | — | Solo inter-servicio (`X-Internal-Key`) |

### 2.3 `clinical-records-service` (`/v1/clinical`)

| Método | Ruta | Gateway | Guardas en Microservicio | `owner` | `vet` | `reception` | `admin` | Propiedad / Regla |
|:------:|------|:-------:|--------------------------|:-------:|:-----:|:-----------:|:-------:|-------------------|
| `POST` | `/v1/clinical/events` | JWT | `JwtHeadersGuard`, `RolesGuard` | No (403) | Sí | No (403) | No (403) | Solo `vet` registra (`FR-6`, `BR-3`, `BR-6`) |
| `PUT` | `/v1/clinical/events/:id` | JWT | `JwtHeadersGuard`, `RolesGuard` | No (403) | Sí (autor) | No (403) | Sí | Si `vet`, valida `veterinarianId === user.sub` (`403`) |
| `GET` | `/v1/clinical/pets/:petId/carnet` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí (propia) | Sí | Sí | Sí | Si `owner`, valida propiedad vía `clients-pets-service` -> `403` si ajena (`BR-8`, `BR-6`) |
| `GET` | `/v1/clinical/pets/:petId/history` | JWT | `JwtHeadersGuard`, `RolesGuard` | No (403) | Sí | Sí | Sí | Historial paginado clínico (`FR-8`, `BR-6`) |

### 2.4 `scheduling-service` (`/v1/scheduling`)

| Método | Ruta | Gateway | Guardas en Microservicio | `owner` | `vet` | `reception` | `admin` | Propiedad / Regla |
|:------:|------|:-------:|--------------------------|:-------:|:-----:|:-----------:|:-------:|-------------------|
| `GET` | `/v1/scheduling/appointments/me` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí | No (403) | No (403) | No (403) | Filtra por `user.clientId` del JWT (`BR-8`) |
| `POST` | `/v1/scheduling/appointments` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí (mascota propia) | No (403) | Sí | Sí | Si `owner`, valida `pet.clientId === user.clientId` -> `403` si ajena (`BR-8`) |
| `PATCH` | `/v1/scheduling/appointments/:id/cancel` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí (cita propia) | No (403) | Sí | Sí | Si `owner`, valida `appointment.clientId === user.clientId` -> `403` si ajena (`BR-8`) |
| `PATCH` | `/v1/scheduling/appointments/:id/status` | JWT | `JwtHeadersGuard`, `RolesGuard` | No (403) | Sí (cita propia) | Sí | Sí | Si `vet`, valida `appointment.vetUserId === user.sub` -> `403` |
| `GET` | `/v1/scheduling/availability` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí | Sí | Sí | Sí | Lectura de bloques disponibles (`FR-3`, `FR-7`) |
| `GET/POST/PATCH/DELETE` | `/v1/scheduling/vets/:vetId/schedules/*` | JWT | `JwtHeadersGuard`, `RolesGuard` | No (403) | No (403) | Sí | Sí | Gestión de agenda semanal (`FR-7`, `BR-14`) |
| `GET/POST/PATCH/DELETE` | `/v1/scheduling/vets/:vetId/blocks/*` | JWT | `JwtHeadersGuard`, `RolesGuard` | No (403) | No (403) | Sí | Sí | Gestión de bloqueos (`FR-7`, `BR-14`) |

### 2.5 `clinic-catalog-service` (`/v1/catalog`, `/internal/*`)

| Método | Ruta | Gateway | Guardas en Microservicio | `owner` | `vet` | `reception` | `admin` | Propiedad / Regla |
|:------:|------|:-------:|--------------------------|:-------:|:-----:|:-----------:|:-------:|-------------------|
| `GET` | `/v1/catalog/clinic/contact` | Pública | — | Público | Público | Público | Público | Contacto oficial de emergencia (`BR-11`) |
| `GET` | `/v1/catalog/specialties` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí | Sí | Sí | Sí | Lectura autenticada (`FR-3`) |
| `GET` | `/v1/catalog/specialties/:id` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí | Sí | Sí | Sí | Lectura autenticada (`FR-3`) |
| `POST/PATCH/DELETE` | `/v1/catalog/specialties/*` | JWT | `JwtHeadersGuard`, `RolesGuard` | No (403) | No (403) | Sí | Sí | Gestión de especialidades (`BR-14`) |
| `GET` | `/v1/catalog/vets` | JWT | `JwtHeadersGuard`, `RolesGuard` | Sí | Sí | Sí | Sí | Listado de veterinarios activos (`UC-03`) |
| `GET/POST/DELETE` | `/v1/catalog/vets/:vetId/specialties/*` | JWT | `JwtHeadersGuard`, `RolesGuard` | No (403) | No (403) | Sí | Sí | Asignación de especialidades (`BR-14`) |
| `GET` | `/internal/vets/:id` | Bloqueada (403) | `InternalKeyGuard` | — | — | — | — | Solo inter-servicio (`X-Internal-Key`) |

### 2.6 `notifications-service` (`/internal/*` y avisos)

| Método | Ruta | Gateway | Guardas en Microservicio | `owner` | `vet` | `reception` | `admin` | Propiedad / Regla |
|:------:|------|:-------:|--------------------------|:-------:|:-----:|:-----------:|:-------:|-------------------|
| `POST` | `/internal/reminders` | Bloqueada (403) | `InternalKeyGuard` | — | — | — | — | Solo inter-servicio (`X-Internal-Key`) |
| `DELETE` | `/internal/reminders` | Bloqueada (403) | `InternalKeyGuard` | — | — | — | — | Solo inter-servicio (`X-Internal-Key`) |

> **Nota sobre avisos de dueño (`user_notifications`)**: En esta rama base, `notifications-service` aún no integra los controladores públicos de avisos de la rama H2; cuando se integren, deben aplicar `@UseGuards(JwtHeadersGuard, RolesGuard, OwnershipGuard)` con `@Roles('owner')` y filtrar/validar estrictamente por `user.sub` (`BR-8`). Adicionalmente, `libs/shared/src/guards/ownership.guard.ts` ya valida `:clientId === user.clientId` y `:userId === user.sub` para el rol `owner`.

---

## 3. Coordinación con Mobile I3 (Contrato de Refresh Token)

Para la app móvil (React Native) y el panel web (React), el flujo de renovación de sesión queda definido así:

1. **Login (`POST /v1/auth/login`)**:
   - **Respuesta `200 OK`**: incluye `accessToken` (JWT vigente por **15 minutos**, `expiresIn: 900`) y `refreshToken` (JWT de renovación vigente por **7 días**, almacenado como hash SHA-256 en `auth.refresh_tokens`), además de los datos sanitizados del usuario (`id`, `email`, `role`, `status`, etc.).
2. **Uso del Access Token**:
   - Enviar `Authorization: Bearer <accessToken>` en todas las peticiones protegidas.
   - El Gateway rechaza si se intenta usar el `refreshToken` como token `Bearer`.
3. **Renovación (`POST /v1/auth/refresh`, ruta pública en Gateway)**:
   - **Body**: `{ "refreshToken": "<refreshToken>" }`
   - **Respuesta `200 OK`**: `{ "accessToken": "<nuevo>", "refreshToken": "<nuevo>", "expiresIn": 900 }`
   - **Rotación estricta**: cada `refreshToken` es de un solo uso; al usarse queda revocado (`revoked_at` en `auth.refresh_tokens`). Si un `refreshToken` ya revocado vuelve a presentarse (posible robo), el servicio revoca **todas** las sesiones activas del usuario y responde `401 UNAUTHORIZED`.
4. **Cierre de sesión (`POST /v1/auth/logout`, requiere Bearer)**:
   - **Body opcional**: `{ "refreshToken": "<refreshToken>" }`. Si se omite, revoca todas las sesiones activas del usuario autenticado.
5. **Cambio de contraseña (`PATCH /v1/auth/password`, requiere Bearer)**:
   - **Body**: `{ "currentPassword": "...", "newPassword": "..." }`. Rehashea con `bcrypt` (coste `12`) y revoca automáticamente todos los refresh tokens activos del usuario.

---

## 4. Contrato de Integración para Mobile F3 / I1 (Edición del Dueño — K3)

1. **Consultar perfil actual (`GET /v1/clients/me`, requiere `Bearer` rol `owner`)**:
   - **Respuesta `200 OK`**: devuelve la ficha del cliente (`id`, `userId`, `rut`, `firstName`, `lastName`, `email`, `phone`, `address`, `district`, `active`).
2. **Editar datos de contacto (`PUT /v1/clients/me` o `PUT /v1/clients/:id`, requiere `Bearer` rol `owner`)**:
   - **Body permitido**: `{ "email"?: string, "phone"?: string }` (al menos uno).
   - **Respuestas**:
     - `200 OK`: ficha del cliente actualizada (también sincroniza el correo de inicio de sesión en `auth-service`).
     - `400 Bad Request`: formato de correo o teléfono inválido, cuerpo vacío o campos no permitidos.
     - `403 Forbidden`: intento de modificar `rut`, nombres u otro campo protegido (`BR-15`), o intento de editar un `:id` de otro cliente (`PUT /v1/clients/:id`).
     - `409 Conflict`: el correo electrónico ya está registrado por otro usuario.
3. **Cambiar contraseña (`PUT /v1/clients/me/password`, requiere `Bearer` rol `owner`)**:
   - **Body**: `{ "currentPassword": string, "newPassword": string }` (`newPassword` de 6 a 72 caracteres).
   - **Respuestas**:
     - `200 OK`: `{ "message": "Contraseña actualizada correctamente" }`.
     - `401 Unauthorized`: contraseña actual incorrecta o token inválido.
   - **Impacto en Mobile**: al cambiar la contraseña se revocan automáticamente todos los `refreshToken` previos del dueño; la app debe limpiar la sesión local y redirigir al inicio de sesión (o autenticar nuevamente).
