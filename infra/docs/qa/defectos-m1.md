# Registro de Defectos — Integración End-to-End Web ↔ Mobile (M1)

Ciclo ejecutado sobre la rama `test/M1-e2e-integracion-web-mobile` (base `origin/develop` `181cb9c1`) contra el ambiente local (`panel-critical`) y el ambiente desplegado en **Kubero UCT** (`https://api-vetconecta.inf.uct.cl` y `https://vetconecta.inf.uct.cl`) el **2 de diciembre de 2026**.

---

## Resumen por Severidad y Estado

| ID | Título corto | Severidad | Estado | Módulo / Rama responsable |
|---|---|---|---|---|
| **DEF-M1-001** | Ruta rota `/mascotas/nueva` en acceso directo desde Clientes | **Alta** | **Resuelto en M1** (`ClientsPage.tsx`) | Frontend (`apps/frontend`) |
| **DEF-M1-002** | Agenda del panel falla con `404` y desalineación de DTOs/catálogos | **Alta** | **Parcial**: puntos 1 y 3 resueltos (#141, N4); punto 2: IDs reales listos (FIX-N4), falta el cuerpo de la reserva telefónica | `scheduling-service` + `apps/frontend` |
| **DEF-M1-003** | JWT de `owner` en Kubero sin `clientId` bloquea `/appointments/me` y reservas | **Alta** | **Resuelto en `develop` — pendiente redeploy Kubero** | `auth-service` / variables Kubero (`CLIENTS_SERVICE_URL`, `INTERNAL_KEY`) |
| **DEF-M1-004** | `GET /v1/catalog/clinic/contact` exige token (`401`) en Kubero (`BR-11`) | **Media** | **Resuelto en `develop` (`4686f0d8`) — pendiente redeploy Kubero** | `api-gateway` |
| **DEF-M1-005** | `POST /v1/scheduling/appointments` rechaza con `404` bloques válidos devueltos por `GET /availability` | **Alta** | **Abierto** en `develop` y Kubero | `scheduling-service` (`SlotAvailabilityAdapter`) |
| **DEF-M1-006** | Funcionalidades UC-04/UC-06 UI/UC-09/UC-12/UC-14 PUT sin integrar a `develop` ni desplegar en Kubero | **Media** | **Abierto (integración pendiente)** | Ramas `I2`, `K1`, `K2`, `K3`, `L2`, `H2`, `M6` |
| **DEF-M1-007** | Título del evento oculto (`height: 0px`) en citas de 30 min en `CalendarView` | **Media** | **Resuelto en N4** (`test/N4-reportes-ui`) | Frontend (`CalendarView.module.css`) |
| **DEF-M1-008** | `GET /v1/pets/:id` sobre mascota ajena retorna `404` en vez de `403` en Kubero (`BR-8`) | **Baja** | **Resuelto en `develop` (`abd8c8df`) — pendiente redeploy Kubero** | `clients-pets-service` |

---

## Detalle de Defectos

### `DEF-M1-001` — Ruta rota `/mascotas/nueva` al agregar mascota desde Clientes
- **Severidad**: Alta | **Estado**: **Resuelto en esta rama (`test/M1-e2e-integracion-web-mobile`)**
- **Componente**: `apps/frontend/src/pages/clients/ClientsPage.tsx` (línea 32)
- **Descripción**: Al hacer clic en el botón de acción *"Agregar mascota a ..."* en la tabla de Clientes (`/clients`), `handleAddPet` navegaba a `/mascotas/nueva?clientId=...`, pero `AppRouter.tsx` define la ruta `ROUTES.petNew` como `/pets/nueva`. El comodín `*` redirigía al usuario a `/login` (y al inicio `/` si ya tenía sesión).
- **Resolución aplicada**: Se reemplazó por ``navigate(`${ROUTES.petNew}?clientId=${client.id}`)`` usando `ROUTES` de `src/utils/navigation.ts`. Verificado con Playwright en `e2e/panel/02-create-pet.spec.ts`.

---

### `DEF-M1-002` — Vista Agenda (`/agend`) recibe `404` en Kubero y mantiene contrato desalineado
- **Severidad**: Alta | **Estado**: **Parcial** (puntos 1 y 3 resueltos; punto 2 a medias: falta el cuerpo de `NewPhoneBooking`)
- **Componentes**: `apps/backend/scheduling-service` y `apps/frontend/src/api/scheduling.api.ts`, `NewPhoneBooking.tsx`, `AgendFilters.tsx`, `AppointmentDetail.tsx`
- **Evidencia en Kubero**: [`evidencia-04-agenda-panel.png`](evidencias/evidencia-04-agenda-panel.png) — banner rojo `"Cannot GET /v1/scheduling/appointments"` (`HTTP 404`).
- **Causa raíz identificada**:
  1. `scheduling-service` (incluso en `develop`, `L1` y `K2`) solo expone `GET /v1/scheduling/appointments/me` (rol `owner`) y no implementa `GET /v1/scheduling/appointments` para el personal clínico (`reception`, `vet`, `admin`).
  2. `NewPhoneBooking.tsx` y `AgendFilters.tsx` envían IDs fijos (`v1`, `v2`, `esp1`..`esp3`) y campos `{ patientName, clientName, phone, date, startTime, endTime }` en lugar de los UUIDs reales de catálogo y `CreateCitaDto` (`{ petId, vetUserId, specialtyId, startTime }`).
  3. `AppointmentDetail.tsx` / `scheduling.api.ts` envían `status: "realizada" | "no_asistio"` a `PATCH /v1/scheduling/appointments/:id/status`, mientras `UpdateEstadoDto` en backend exige `"completed" | "no_show"`.
- **Acción recomendada**: Implementar `GET /v1/scheduling/appointments` en `scheduling-service` (con filtros por fecha/vet/especialidad/estado y datos enriquecidos o mapeados en frontend) y alinear los DTOs del módulo de agenda en `apps/frontend`.

- **Resolución parcial (N4)**: punto 3 corregido en `apps/frontend/src/api/scheduling.api.ts`, que traduce los estados en el borde con la API (`realizada` → `completed`, `no_asistio` → `no_show` al enviar; `booked`/`confirmed`/`completed`/`cancelled`/`no_show` → español al recibir). Pruebas en `src/api/scheduling.api.test.ts`. El mock de Playwright (`e2e/helpers/mockApi.ts`) ahora usa los estados en inglés y rechaza con `400` otro valor, igual que `UpdateEstadoDto`. **Siguen abiertos**: punto 1 (falta `GET /v1/scheduling/appointments` en `scheduling-service`) y punto 2 (IDs fijos y payload de `NewPhoneBooking`/`AgendFilters`; depende del catálogo real de vets y especialidades que trae L1, PR #88).
- **Resolución del punto 1 (FIX-M1, PR #141)**: `scheduling-service` expone `GET /v1/scheduling/appointments` (roles `vet`, `reception`, `admin`) con filtros opcionales `vetId`, `specialtyId`, `status` y rango `[from, to)`, y un tope de 500 citas. El frontend mapea `startTime`/`endTime`/`vetUserId` a `start`/`end`/`vetId` y deja texto vacío en los nombres que la API aún no envía.
- **Resolución parcial del punto 2 (FIX-N4)**: `AgendFilters` y `NewPhoneBooking` ya no usan IDs fijos; sus opciones salen de `GET /v1/catalog/vets` y `GET /v1/catalog/specialties`, así que el filtro coincide con los `vetId`/`specialtyId` reales de las citas. **Sigue abierto**: `NewPhoneBooking` todavía envía `{ patientName, clientName, phone, date, startTime, endTime }`; para que `POST /v1/scheduling/appointments` lo acepte debe elegir una mascota existente (`petId`) y un bloque libre (`startTime` de `GET /v1/scheduling/availability`), según `CreateCitaDto`. Es un rediseño del formulario, no una corrección de IDs. Tampoco llegan aún los nombres de paciente, tutor y veterinario en el listado de citas.
---

### `DEF-M1-003` — JWT de dueño en Kubero carece de `clientId`, bloqueando `UC-03` móvil
- **Severidad**: Alta | **Estado**: **Resuelto en `develop` — pendiente redeploy en Kubero**
- **Componente**: `apps/backend/auth-service` + configuración de entorno en Kubero (`CLIENTS_SERVICE_URL`, `INTERNAL_KEY`)
- **Evidencia en Kubero**: `GET /v1/scheduling/appointments/me` con el token real de `dueno1@vetconecta.cl` responde `403 FORBIDDEN`: `"El usuario no tiene un client_id asociado (BR-8)."`
- **Causa raíz**: La imagen desplegada actualmente en Kubero corresponde a una versión previa a los ajustes de `develop` (`fix/general-adjustments` + `M3`), donde `auth-service` no resolvía `clientId` vía `GET /internal/clients/by-user/:userId` al emitir el JWT de `owner`.
- **Acción recomendada**: Publicar nuevas imágenes desde `develop` en `ghcr.io` y verificar en Kubero que `CLIENTS_SERVICE_URL=http://localhost:3002` e `INTERNAL_KEY` coincidan entre `auth-service` y `clients-pets-service`.

---

### `DEF-M1-004` — Ruta de emergencia `/v1/catalog/clinic/contact` exige JWT en Kubero (`BR-11`)
- **Severidad**: Media | **Estado**: **Resuelto en `develop` (`4686f0d8`) — pendiente redeploy en Kubero**
- **Componente**: `apps/backend/api-gateway`
- **Evidencia en Kubero**: `scripts/smoke-test.js` y `resultados-despliegue.json` muestran `401 UNAUTHORIZED` sin token y `200 OK` con token.
- **Acción recomendada**: Se resuelve automáticamente al reconstruir y reiniciar el backend de Kubero desde `develop`.

---

### `DEF-M1-005` — Desincronización entre `GET /v1/scheduling/availability` y `POST /v1/scheduling/appointments`
- **Severidad**: Alta | **Estado**: **Abierto** (presente en Kubero y `develop`)
- **Componente**: `apps/backend/scheduling-service/src/modules/appointments/availability/slot-availability.adapter.ts`
- **Evidencia en Kubero**:
  - `GET /v1/scheduling/availability?specialtyId=4444...441&vetId=5555...551&from=2026-12-03&to=2026-12-09` responde `200 OK` con **75 bloques libres**, iniciando en `2026-12-03T09:00:00-03:00`.
  - Al intentar reservar exactamente ese bloque vía `POST /v1/scheduling/appointments`, el backend responde **`404 NOT_FOUND`**: `"El veterinario no tiene un bloque disponible a esa hora."`
  - En cambio, al reservar un bloque precargado manualmente en la tabla `scheduling.availability_slots` (`2026-12-03T11:00:00-03:00`), la creación retorna `201` y la doble reserva `409` (`BR-5`).
- **Causa raíz**: `GET /availability` calcula los bloques dinámicamente desde `vet_schedules` y `vet_blocks`, pero `AppointmentsService.create` sigue inyectando el adaptador provisional `SlotAvailabilityAdapter`, que consulta exclusivamente la tabla estática `scheduling.availability_slots`.
- **Acción recomendada**: Reemplazar `SlotAvailabilityAdapter` en `AppointmentsModule` por un adaptador que valide contra `AvailabilityService` (`vet_schedules` + `vet_blocks` + especialidad activa del veterinario en `clinic-catalog-service`), tal como indica el comentario de `availability.port.ts`.

---

### `DEF-M1-006` — Módulos de alcance `UC-04`, `UC-06` (UI), `UC-09`, `UC-12` y `UC-14` pendientes de integración/despliegue
- **Severidad**: Media | **Estado**: **Abierto (dependiente de PRs de otros equipos)**
- **Evidencia en Kubero**:
  - `UC-04` (`GET /v1/notifications/me`): `404` — endpoints públicos en rama `feat/H2-notifications-engine`.
  - `UC-06` / `UC-08` UI panel (`/pets/:id/atencion`, `/pets/:id/historial`): `PlaceholderPage` en `develop` — implementación en `feat/I2-eventos-clinicos`.
  - `UC-09` (`GET /v1/clinical/pets/:id/treatments`): `404` — implementación en `feat/K1-treatment-regimen`.
  - `UC-12` (`GET/POST .../rating`, `GET /v1/scheduling/ratings/summary`, UI `/reports`): `404` y `PlaceholderPage` — implementaciones en `feat/K2-calificaciones` y `feat/L2-panel-reportes`.
  - `UC-14` (`PUT /v1/clients/me`, `PUT /v1/clients/me/password`): `404` (`PATCH /v1/clients/me` sí funciona `200`) — implementación en `feat/K3-editar-datos-dueno`.
  - Swagger agregado (`/docs-json`): `23` rutas en Kubero; faltan rutas de `clients-pets-service` (ya agregadas en `docs/M6-documentacion-tecnica` / `feat/K3`).

---

### `DEF-M1-007` — Título del evento oculto (`height: 0px`) en citas de 30 minutos en `CalendarView`
- **Severidad**: Media | **Estado**: **Resuelto en N4** (`test/N4-reportes-ui`)
- **Componente**: `apps/frontend/src/pages/scheduling/components/CalendarView.module.css`
- **Evidencia**: Detectado por Playwright en `04-agenda.spec.ts` (`Expected: visible, Received: hidden` sobre `<div class="_eventTitle">`) y visible en captura `test-failed-1.png`.
- **Causa raíz**: Las tarjetas de citas de 30 minutos tienen `height: 30px` (`padding: 4px 6px`, `display: flex; flex-direction: column; overflow: hidden`). Como `.eventTime` (`09:00 - 09:30 | confirmada`) no tiene `white-space: nowrap`, envuelve en dos líneas y comprime al hermano flex `.eventTitle` (`overflow: hidden`) hasta `height: 0px`.
- **Acción recomendada**: Agregar `flex-shrink: 0` a `.eventTitle`, `white-space: nowrap; overflow: hidden; text-overflow: ellipsis;` a `.eventTime`, o aumentar la altura mínima de `.eventCard` a `40px`.

- **Resolución (N4)**: `.eventTitle` con `flex-shrink: 0` y `.eventTime` en una sola línea (`white-space: nowrap; overflow: hidden; text-overflow: ellipsis`). Medido en navegador con una tarjeta de 30 px: el título pasa de 6 px de alto a 15 px (línea completa).
---

### `DEF-M1-008` — `GET /v1/pets/:id` sobre mascota ajena retorna `404` en Kubero en lugar de `403` (`BR-8`)
- **Severidad**: Baja | **Estado**: **Resuelto en `develop` (`abd8c8df`) — pendiente redeploy en Kubero**
- **Evidencia en Kubero**: Con sesión de `dueno1@vetconecta.cl`, `GET /v1/pets/33333333-3333-3333-3333-333333333333` (Rex, de `dueno2`) responde `404`, mientras que `GET /v1/clinical/pets/.../carnet` responde correctamente `403`. En `develop`, el commit `abd8c8df` (`[M3]`) ya retorna `403 Forbidden` sin filtrar ni exponer datos ajenos.
