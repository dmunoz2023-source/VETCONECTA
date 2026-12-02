# Trazabilidad de requisitos y catálogo de endpoints

Estado revisado contra `develop` del 2 de diciembre de 2026 (con M1, M3, M5, K3 y J1 ya integrados), levantando el sistema con el
README y llamando a cada endpoint. El registro de defectos de la integración end-to-end está en
[`qa/defectos-m1.md`](qa/defectos-m1.md) y la matriz endpoint × rol, en [`security/endpoint-role-matrix.md`](security/endpoint-role-matrix.md).

Cómo leer el estado de cada fila:

* **develop**: ya está integrado en `develop` y funciona.
* **develop, con limitación**: está integrado, pero hay un problema conocido (se indica cuál).
* **rama `x`**: existe en una rama todavía no integrada (se pasa a *develop* al aprobarse su pull request).
* **pendiente (tarea)**: aún no existe; la tarea del Sprint 3 que lo cubre.

Las rutas públicas pasan por el gateway con el prefijo `/v1`. Las rutas `/internal` solo las llaman otros microservicios con
la cabecera `X-Internal-Key` y **nunca** se publican en el gateway ni en Swagger. `owner*` significa que, además del rol, el
servicio comprueba que el recurso pertenezca al usuario del token (BR-8, BR-12): si es de otro dueño, responde 403.

## 1. Matriz FR → servicio → endpoint → pantalla

| FR | Requisito | Servicio | Endpoint(s) | Pantalla del panel | Estado |
| --- | --- | --- | --- | --- | --- |
| FR-1 | Registro y autenticación de dueños (UC-01) | auth | `POST /v1/auth/register`, `POST /v1/auth/login`, `POST /v1/auth/refresh`, `POST /v1/auth/logout`, `GET /v1/auth/me` | `/login` | develop (M3): registro de dueños, login con correo o RUT, refresh token con rotación y logout. Login y registro admiten 5 intentos por minuto por IP (429) y el refresh, 10. Verificación de correo: pendiente. **Limitación:** `auth-service` no arranca en una instalación limpia (ver «Problemas conocidos») |
| FR-2 | Ver mascotas y carnet digital con edad (UC-02) | clients-pets + clinical | `GET /v1/pets/:id`, `GET /v1/clinical/pets/:petId/carnet` (acepta `?page=&limit=` y devuelve el total en `X-Total-Count`) | `/pets/:id` (ficha de la mascota). El carnet en pantalla es un marcador (`/pets/:id/historial`) | API: develop. Pantalla del carnet: rama `feat/I2-eventos-clinicos` |
| FR-3 | Reservar hora (UC-03) | scheduling (+ catalog, clients-pets) | `GET /v1/scheduling/availability`, `POST /v1/scheduling/appointments`, `PATCH /v1/scheduling/appointments/:id/cancel`, `GET /v1/scheduling/appointments/me` | `/agend` | develop. El JWT del dueño ya trae `clientId`: puede ver sus citas y reservar una hora que entregue la disponibilidad (probado; una segunda reserva de la misma hora responde 409). **Limitación:** la agenda del panel pide `GET /v1/scheduling/appointments`, que no existe (404) |
| FR-4 | Recordatorios push 24 h antes (UC-04) | notifications (programa scheduling) | internos `POST` y `DELETE /internal/reminders` (H1); públicos `POST /v1/notifications/devices`, `DELETE /v1/notifications/devices/:token`, `GET /v1/notifications/me`, `PATCH /v1/notifications/:id/read` (H2) | — (la app móvil) | rutas internas: develop (H1). Rutas públicas: rama `feat/H2-notifications-engine` |
| FR-5 | Gestionar clientes y fichas de mascotas (UC-05) | clients-pets | `GET`/`POST /v1/clients`, `GET`/`PATCH /v1/clients/:id`, `POST /v1/pets`, `PATCH`/`DELETE /v1/pets/:id` | `/clients`, `/pets`, `/pets/nueva`, `/pets/:id/editar` | develop, **con limitación**: `POST /v1/clients` responde 500 si no se envía `userId` (la columna `user_id` es `NOT NULL` y nada la rellena); un RUT repetido sí responde 409. El panel además llama a `DELETE /v1/clients/:id`, que no existe |
| FR-6 | Registrar eventos clínicos (UC-06) | clinical | `POST /v1/clinical/events`, `PUT /v1/clinical/events/:id` | `/pets/:id/atencion` | API: develop, con una limitación: `petId` debe ser un UUID v4, y las mascotas del seed no lo son (responden 400; se registra sin problema sobre mascotas creadas desde la API). Pantalla: rama `feat/I2-eventos-clinicos` (en develop es un marcador) |
| FR-7 | Gestionar disponibilidad y agenda (UC-07) | scheduling (+ catalog) | `/v1/scheduling/vets/:vetId/schedules` y `/blocks` (GET, POST, PATCH, DELETE), `/v1/catalog/specialties`, `/v1/catalog/vets/:vetId/specialties` | `/agend`; `/config` (L1) | API: develop. La agenda del panel responde 404 (ver FR-3). Pantalla de configuración: rama `feat/L1-configuracion-agenda` |
| FR-8 | Consultar historial clínico (UC-08) | clinical | `GET /v1/clinical/pets/:petId/history` | `/pets/:id/historial` | API: develop. Pantalla: marcador; vista detallada pendiente (L3) |
| FR-9 | Recordatorio de medicamentos (UC-09) | clinical (+ app móvil) | pauta de tratamiento sobre un evento y su consulta por mascota | formulario de evento, sección *Tratamiento* | pendiente (K1) |
| FR-10 | Acceso de emergencia (UC-10) | catalog | `GET /v1/catalog/clinic/contact` | — (la app móvil) | develop. En el ambiente desplegado exigía token; el defecto está resuelto en `develop` (DEF-M1-004) |
| FR-11 | Selector multi-mascota (UC-11) | clients-pets | `GET /v1/clients/me/pets` | — (la app móvil) | develop |
| FR-12 | Calificación post-consulta (UC-12) | scheduling | `POST /v1/scheduling/appointments/:id/rating`, `GET /v1/scheduling/ratings`, `GET /v1/scheduling/ratings/summary` | `/reports` (L2) | rama `feat/K2-calificaciones`. Dashboard: pendiente (L2) |
| FR-13 | Autenticación de personal clínico (UC-13) | auth (+ guardas en todos) | `POST /v1/auth/login` (el rol viene en el JWT); `DELETE /v1/auth/users/:id` (admin suspende una cuenta); alta de personal `POST /v1/auth/staff` | `/login`, rutas restringidas por rol | login, guardas y suspensión de cuentas: develop. Alta de personal: pendiente (no asignada) |
| FR-14 | Editar datos propios (UC-14) | auth + clients-pets | `GET`/`PUT`/`PATCH /v1/clients/me` (correo y teléfono), `PUT /v1/clients/:id` (valida que sea el cliente del token), `PUT /v1/clients/me/password`, `PATCH /v1/auth/password` | — (la app móvil) | develop (K3). Cambiar el RUT o el nombre responde 403 (BR-15); un correo repetido, 409 |

### Requisitos no funcionales

| NFR | Dónde se resuelve | Evidencia |
| --- | --- | --- |
| NFR-1: respuesta < 2 s en el 95 % | Índices en carnet, agenda y disponibilidad; llamadas internas locales | [`infra/db/optimization/README.md`](../db/optimization/README.md): medición SQL antes y después con el log de consultas lentas: carnet y disponibilidad responden en menos de 20 ms en la base de datos (peor caso, una mascota con 5.000 eventos: ~15 ms). El p95 extremo a extremo lo mide N2 |
| NFR-2: 99 % de disponibilidad | PM2 reinicia cualquier proceso que caiga (`ecosystem.config.js`); un fallo en notificaciones no tumba la agenda | Configurado en M5; sin medición todavía |
| NFR-3: seguridad con JWT | JWT verificado una vez en el gateway; `RolesGuard` por endpoint; `/internal` con `X-Internal-Key`; límite de intentos de login, helmet y CORS limitado (M3) | Matriz endpoint × rol y pruebas automatizadas: [`security/endpoint-role-matrix.md`](security/endpoint-role-matrix.md) |
| NFR-4: privacidad | `owner*` compara el dueño del recurso con el usuario del token y responde 403 si es ajeno | Pruebas de acceso a recursos ajenos (M3) |
| NFR-5: resiliencia sin conexión | Caché y notificaciones locales en la app móvil | Responsabilidad de Mobile |
| NFR-6: reserva en ≤ 5 pasos | El catálogo entrega especialidades y veterinarios filtrados; scheduling entrega bloques libres | Responsabilidad de Mobile |

## 2. Catálogo de endpoints en `develop`

Los roles son los declarados con `@Roles(...)` en cada controlador. «Todos» = cualquier usuario autenticado. Cada endpoint
documenta en Swagger sus códigos de error y un ejemplo de respuesta.

### auth-service · `/v1/auth`

| Método y ruta | Roles | Propósito |
| --- | --- | --- |
| `POST /v1/auth/register` | público | Registra un dueño (rol `owner`); 409 si el correo ya existe. 5 por minuto por IP |
| `POST /v1/auth/login` | público | Body `{ identifier, password }`, con el correo o el RUT como `identifier`. Devuelve los datos del usuario, un `accessToken` (15 min) y un `refreshToken` (7 días). 5 por minuto por IP |
| `POST /v1/auth/refresh` | público | Rota el refresh token (de un solo uso) y entrega un par nuevo. 10 por minuto por IP |
| `POST /v1/auth/logout` | todos | Revoca el refresh token indicado o todas las sesiones del usuario |
| `GET /v1/auth/me` | todos | Usuario autenticado, con su `clientId` si es dueño |
| `PATCH /v1/auth/password` | todos | Cambia la contraseña y revoca las sesiones activas |
| `DELETE /v1/auth/users/:id` | admin | Suspende una cuenta (baja lógica); un admin no puede suspender la suya |

### clients-pets-service · `/v1/clients`, `/v1/pets`

| Método y ruta | Roles | Propósito |
| --- | --- | --- |
| `GET /v1/clients?q=&page=&limit=` | reception, admin, vet | Busca clientes por RUT, nombre o teléfono |
| `POST /v1/clients` | reception, admin | Crea un cliente; 409 si el RUT ya existe. Ver la limitación de FR-5 |
| `GET /v1/clients/:id` | reception, admin, vet | Ficha del cliente con sus mascotas |
| `PATCH /v1/clients/:id` | reception, admin | Actualiza un cliente |
| `PUT /v1/clients/:id` | owner\* | Edita los datos de contacto propios, validando que `:id` sea el cliente del token (403 si es otro) |
| `GET /v1/clients/me` | owner | Perfil del dueño autenticado |
| `PUT /v1/clients/me`, `PATCH /v1/clients/me` | owner | Edita correo y teléfono; RUT o nombre responden 403 (BR-15); correo repetido, 409 |
| `PUT /v1/clients/me/password` | owner | Cambia la contraseña verificando la actual |
| `GET /v1/clients/me/pets` | owner | Mascotas del dueño (selector multi-mascota) |
| `POST /v1/pets` | reception, admin | Crea una mascota asociada a un cliente |
| `GET /v1/pets/:id` | owner\*, vet, reception, admin | Ficha con la edad calculada; 403 si la mascota es de otro dueño |
| `PATCH /v1/pets/:id` | reception, admin, vet | Actualiza una mascota |
| `DELETE /v1/pets/:id` | admin | Baja lógica (`active = false`): la mascota deja de aparecer y su ficha responde 404. Se reactiva con `PATCH /v1/pets/:id` y `{ "active": true }`; el panel no lo ofrece |
| `GET /internal/pets/:id`, `GET /internal/pets/:id/owner/:userId` | interno | Validan que la mascota existe y de quién es |

### clinical-records-service · `/v1/clinical`

| Método y ruta | Roles | Propósito |
| --- | --- | --- |
| `POST /v1/clinical/events` | vet | Registra un evento clínico (consulta, vacuna o control); el veterinario sale del JWT |
| `PUT /v1/clinical/events/:id` | vet, admin | Corrige un evento; queda auditado |
| `GET /v1/clinical/pets/:petId/carnet?page=&limit=` | owner\*, vet, reception | Línea de tiempo del carnet; sin parámetros devuelve todo (arreglo), con ellos una página y el total en `X-Total-Count`. De solo lectura para el dueño (BR-6) |
| `GET /v1/clinical/pets/:petId/history?page=&limit=` | vet, reception | Historial paginado |

### scheduling-service · `/v1/scheduling`

| Método y ruta | Roles | Propósito |
| --- | --- | --- |
| `GET /v1/scheduling/availability?vetId=&specialtyId=&from=&to=` | todos | Bloques libres de un veterinario para una especialidad; rango máximo de 30 días; 422 si el veterinario está inactivo o no atiende la especialidad (BR-4) |
| `POST /v1/scheduling/appointments` | owner\*, reception, admin | Reserva una hora (transacción con bloqueo de fila, BR-5); 409 si ya está ocupada; 503 si clients-pets no responde |
| `GET /v1/scheduling/appointments/me` | owner | Citas del dueño, con filtro por estado y paginación |
| `PATCH /v1/scheduling/appointments/:id/cancel` | owner\*, reception, admin | Cancela y libera el horario; 400 si la cita ya comenzó |
| `PATCH /v1/scheduling/appointments/:id/status` | vet, reception, admin | Marca la cita como `completed` o `no_show` |
| `GET`/`POST /v1/scheduling/vets/:vetId/schedules` | reception, admin | Horario semanal del veterinario |
| `PATCH`/`DELETE /v1/scheduling/vets/:vetId/schedules/:id` | reception, admin | Edita o elimina un turno |
| `GET`/`POST /v1/scheduling/vets/:vetId/blocks` | reception, admin | Bloqueos (vacaciones, feriados) |
| `PATCH`/`DELETE /v1/scheduling/vets/:vetId/blocks/:id` | reception, admin | Edita o elimina un bloqueo; informa las citas afectadas |

### clinic-catalog-service · `/v1/catalog`

| Método y ruta | Roles | Propósito |
| --- | --- | --- |
| `GET /v1/catalog/clinic/contact` | todos | Teléfono, teléfono de emergencia y WhatsApp oficiales (BR-11) |
| `GET /v1/catalog/vets?specialtyId=` | todos | Veterinarios activos, filtrables por especialidad |
| `GET /v1/catalog/specialties`, `GET /v1/catalog/specialties/:id` | todos | Especialidades |
| `POST`/`PATCH`/`DELETE /v1/catalog/specialties[/:id]` | reception, admin | Gestión de especialidades |
| `GET`/`POST /v1/catalog/vets/:vetId/specialties`, `DELETE .../:specialtyId` | reception, admin | Especialidades que atiende cada veterinario |
| `GET /internal/vets/:id` | interno | Veterinario activo y sus especialidades (BR-4) |

### notifications-service

Hoy solo expone rutas internas: `POST` y `DELETE /internal/reminders` (H1). Sus rutas públicas (`/v1/notifications/...`) llegan
con H2, por eso no aparece en el Swagger ni publica `/docs-json`.

## 3. Problemas conocidos de `develop`

Encontrados al levantar el sistema con el README. Ninguno se resuelve en la tarea de documentación; están aquí para que el
panel, Mobile y la demo no se sorprendan.

| Problema | Efecto | Dónde se corrige |
| --- | --- | --- |
| `@nestjs/throttler` queda instalado en la raíz y usa `@nestjs/core` 12; `auth-service` usa la 10 | En una instalación limpia `auth-service` no arranca (`Nest can't resolve dependencies of the ThrottlerGuard`) y no hay login | Dependencias de `auth-service` (M3) |
| `POST /v1/clients` no recibe `userId` y la columna `user_id` es `NOT NULL` | Crear un cliente desde el panel responde 500 | `clients-pets-service` (F1/D4.2) |
| La agenda del panel llama a `GET /v1/scheduling/appointments` | Responde 404 y la agenda queda vacía (DEF-M1-002) | `scheduling-service` y panel |
| El panel envía `realizada` y `no_asistio` | La API solo acepta `completed` y `no_show`: responde 400 | Panel |
| El panel llama a `DELETE /v1/clients/:id` | La ruta no existe (404) | Panel o `clients-pets-service` |
| Los ids del seed no son UUID v4 | `POST /v1/clinical/events` rechaza las mascotas del seed con 400 | DTO de eventos clínicos |
| El panel no permite reactivar una mascota dada de baja | Hay que hacerlo con `PATCH /v1/pets/:id` y `{ "active": true }` | Panel (I1) |

## 4. Diferencias entre el diseño y lo implementado

Para que Mobile y el panel no se sorprendan:

| Tema | Diseño original | Implementado |
| --- | --- | --- |
| Corregir un evento clínico | `PATCH /v1/clinical/events/:id` | `PUT /v1/clinical/events/:id` |
| Cambiar el estado de una cita | `realizada` / `no_asistio` | `completed` / `no_show` (los estados se guardan en inglés) |
| Agenda del panel | `GET /v1/scheduling/appointments` (por fecha, veterinario o estado) | No existe: responde 404. Solo está `GET .../appointments/me` para el dueño |
| Edición de datos del dueño | `PATCH /v1/clients/me` | K3 agregó `PUT /v1/clients/me` y deja `PATCH` como alias; también `PUT /v1/clients/:id` |
| Sesión | Un token de acceso | `accessToken` de 15 minutos y `refreshToken` de 7 días con rotación (`/v1/auth/refresh`) |
| Pauta de tratamiento | `POST /v1/clinical/events/:id/treatments` y `GET /v1/clinical/pets/:petId/treatments` | K1 pide `GET /mascotas/:id/tratamientos`; falta acordar el nombre final |
| Contacto de emergencia | `GET /v1/catalog/clinic` | `GET /v1/catalog/clinic/contact` (G1) |
| Avisos del dueño | `GET /v1/notifications/me` | La rama H2 usa esa misma ruta |
