# Matriz de Pruebas End-to-End Web ↔ Mobile (UC-01 a UC-14) — M1

- **Rama de pruebas**: `test/M1-e2e-integracion-web-mobile` (base `origin/develop` `181cb9c1`)
- **Fecha de ejecución en ambiente desplegado**: `2026-12-02T08:56:42Z` (05:56 hora Chile)
- **Ambiente desplegado evaluado (Kubero UCT)**:
  - API Gateway: `https://api-vetconecta.inf.uct.cl` (`23` rutas en `/docs-json`)
  - Panel Web: `https://vetconecta.inf.uct.cl`
- **Referencia funcional**: `SRS — VetConecta` (UC-01 a UC-14, FR-1 a FR-14, NFR-1 a NFR-6, BR-1 a BR-15)
- **Evidencia automatizada**: [`resultados-despliegue.json`](evidencias/resultados-despliegue.json) y capturas PNG en [`evidencias/`](evidencias/README.md)

---

## 1. Resumen Ejecutivo

| Suite / Verificación | Alcance | Resultado |
|---|---|---|
| **Vitest + React Testing Library (`npm run test --workspace=frontend`)** | Unitarias e integración UI con MSW (auth, permisos, agenda) | **13 / 13 aprobados** (4 archivos) |
| **Playwright `panel-critical` (`npm run test:e2e --workspace=frontend`)** | Flujos críticos del panel web: login/RBAC, alta mascota + cruce app, evento clínico + carnet, agenda + conflicto 409 | **11 / 11 aprobados** (4 specs) |
| **Smoke test Kubero (`scripts/smoke-test.js`)** | HTTPS, Swagger, login 4 roles, lecturas, 401 sin token, contacto público, CORS y rutas SPA | **13 PASS, 2 WARN, 0 FAIL** |
| **Playwright `deployed-e2e` (`npm run test:e2e:deployed --workspace=frontend`)** | Ejecución real Web ↔ Mobile contra Kubero UCT (2 specs E2E, 14 checks UC-01..UC-14) | **2 / 2 specs ejecutados** (`5 PASS`, `9 PARTIAL_BLOCKED`, `0 FAIL`) |

> **Interpretación del estado `PARTIAL_BLOCKED` en Kubero**: Ningún endpoint desplegado falló por error `500` ni caída de servicio. Los bloqueos observados corresponden exclusivamente a: (1) **desfase de despliegue en Kubero** respecto a correcciones ya presentes en `develop` (M3, `fix/general-adjustments`, M6), (2) **brechas de integración** entre ramas aún no fusionadas a `develop` (`I2`, `K1`, `K2`, `K3`, `L2`, `H2`), y (3) **2 defectos de contrato en `scheduling-service` / agenda** (`DEF-M1-002` y `DEF-M1-005`) documentados en [`defectos-m1.md`](defectos-m1.md).

---

## 2. Medición de Rendimiento (`NFR-1`: respuesta < 2000 ms)

| Endpoint medido en Kubero | Caso de uso | Latencia medida | Criterio NFR-1 (< 2000 ms) |
|---|---|---:|:---:|
| `GET /v1/auth/me` (owner) | UC-01 | 257 ms | **Cumple** |
| `GET /v1/clients/me/pets` (owner) | UC-02 / UC-11 | 295 ms | **Cumple** |
| `GET /v1/clinical/pets/:id/carnet` (owner) | UC-02 / UC-06 | 60 – 65 ms | **Cumple** |
| `GET /v1/clinical/pets/:id/history` (vet) | UC-08 | 74 ms | **Cumple** |
| `GET /v1/scheduling/availability` (owner, rango 7 días) | UC-03 | 140 ms | **Cumple** |
| `GET /v1/scheduling/vets/:vetId/schedules` (reception) | UC-07 | 64 ms | **Cumple** |
| `GET /v1/catalog/clinic/contact` (owner) | UC-10 | 69 ms | **Cumple** |

---

## 3. Matriz de Pruebas por Caso de Uso (`UC-01` a `UC-14`)

| ID | UC | Escenario / Flujo Cruzado | Actor(es) | Capa(s) | Precondición / Datos | Resultado Esperado (SRS / BR) | Resultado Local (`panel-critical`) | Resultado Desplegado (Kubero UCT) | Defectos / Notas |
|---|---|---|---|---|---|---|---|---|---|
| **TC-01** | **UC-01** | Registro y login de dueño en Mobile (`POST /v1/auth/login`, `GET /v1/auth/me`) | Dueño | Auth ↔ Mobile | `dueno1@vetconecta.cl` | Login `201` con `accessToken` válido y claim `clientId`; `GET /v1/auth/me` `200`; clave errónea `401` (FR-1, NFR-3) | Aprobado (mock JWT) | **Parcial** (`200` en `/me`, 257 ms; JWT sin `clientId`) | `DEF-M1-003` (resuelto en `develop`, falta redeploy) |
| **TC-02** | **UC-02** | Ver mascotas y carnet digital con edad calculada y solo lectura | Dueño | Clients-Pets + Clinical ↔ Mobile | `dueno1` → `Polo`, `Luna`; `Rex` (ajeno) | Edad calculada desde `birthDate` (`BR-2`); carnet cronológico < 2s (`NFR-1`); `POST` clínico `403` (`BR-6`); mascota ajena `403` (`BR-8`) | Aprobado | **Parcial** (carnet `200` en 60 ms; `BR-6` `403`; `Rex` carnet `403`, `Rex` ficha `404`) | `DEF-M1-008` (`404` en vez de `403` en Kubero pre-M3) |
| **TC-03** | **UC-03** | Consultar disponibilidad y reservar hora desde App Mobile | Dueño | Catalog + Scheduling ↔ Mobile | `vetId=5555...551`, `specialtyId=4444...441`, `from..to` 7 días | Disponibilidad `200` < 2s (`NFR-1`); reserva exitosa (`201`) y rechazo `409` en bloque ocupado (`BR-5`) | Aprobado (en modal agenda) | **Parcial** (disponibilidad `200` en 140 ms, 75 bloques; reserva como `owner` `403`; reserva sobre slot calculado `404`) | `DEF-M1-003`, `DEF-M1-005` |
| **TC-04** | **UC-03** *(Cruce 2)* | **Reservar hora → ver en Agenda / rechazar doble reserva (409) → cancelar** | Recepción / Dueño → Recepción | Scheduling ↔ Web / Mobile | Slot seed `2026-12-03T11:00:00-03:00` y `GET /v1/scheduling/appointments` | Cita creada (`201`), doble reserva bloqueada (`409` `BR-5`), cancelación (`200`), visible en `/agend` | Aprobado (`04-agenda.spec.ts`) | **Parcial** (API `201` + `409` + `cancel 200` OK; UI `/agend` recibe `404` en `GET /appointments`) | `DEF-M1-002`, `DEF-M1-005` |
| **TC-05** | **UC-04** | Recibir notificaciones / recordatorios 24h (`GET /v1/notifications/me`) | Dueño | Notifications ↔ Mobile | `dueno1` autenticado | Listado de avisos propios y recordatorio 24h previo a la cita (FR-4, BR-7) | N/A (solo Mobile/Backend) | **Bloqueado (`404`)** | `DEF-M1-006` (endpoints `H2` no integrados en `develop`) |
| **TC-06** | **UC-05** | Gestionar clientes y acceso directo "+ Agregar mascota" desde Clientes | Recepción / Admin | Web Panel (`ClientsPage`) ↔ Clients-Pets | `Owner One` (`12.345.678-9`) | Alta/edición/baja de cliente; clic en icono mascota navega a `/pets/nueva?clientId=...` con dueño precargado (FR-5, BR-1) | Aprobado (`02-create-pet.spec.ts`) | **Aprobado** (`evidencia-02-clientes-panel.png`; fix `/pets/nueva` aplicado en M1) | `DEF-M1-001` resuelto en esta rama |
| **TC-07** | **UC-05 → UC-02** *(Cruce 1)* | **Crear mascota en Panel Web → ver en la App Mobile** | Recepción (Web) → Dueño (Mobile) | Web Panel → API → Mobile | Mascota temporal `QA-M1-Firulais-4235` asociada a `Owner One` | Creada en `/pets/nueva`, redirige a `/pets/:id` con edad calculada (`BR-2`) y aparece inmediatamente en `GET /v1/clients/me/pets` | Aprobado (`02-create-pet.spec.ts`) | **Aprobado** (`evidencia-03-crear-mascota-ficha.png`, `200` en 295 ms, limpieza posterior `DELETE 200`) | Flujo E2E completo verificado en Kubero |
| **TC-08** | **UC-06** *(Cruce Panel → Carnet)* | **Registrar evento clínico en Panel → ver en carnet digital del dueño** | Veterinario (Web) → Dueño (Mobile) | Web Panel / API → Clinical → Mobile | `veterinario@vetconecta.cl`, evento `checkup` sobre mascota temporal | `POST /v1/clinical/events` (`201`) asocia `veterinarianId` (`BR-3`), aparece en `GET /v1/clinical/pets/:id/carnet` (`200`, 65 ms); `owner` y `reception` reciben `403` (`BR-6`, `BR-14`) | Aprobado (`03-clinical-event.spec.ts`) | **Aprobado en API**; UI `/pets/:id/atencion` sigue con `PlaceholderPage` en `develop` | `DEF-M1-006` (UI clínica en rama `feat/I2-eventos-clinicos`) |
| **TC-09** | **UC-07** | Gestionar agenda clínica, filtros, bloqueos y horarios de veterinarios | Recepción / Admin | Web Panel (`AgendPage`) ↔ Scheduling | `/agend`, `/schedules`, `/blocks` | Calendario muestra citas, filtra por texto/vet/estado, alterna Semana/Día, consulta horarios y bloqueos (FR-7) | Aprobado (`04-agenda.spec.ts`) | **Parcial** (`schedules=200` 64 ms, `blocks=200`; `/agend` recibe `404` en `GET /appointments`) | `DEF-M1-002`, `DEF-M1-007` |
| **TC-10** | **UC-08** | Consultar historial clínico paginado de mascota | Veterinario / Recepción | Web Panel / Clinical | `GET /v1/clinical/pets/:id/history` | `200` con metadatos de paginación para `vet`/`reception`; `403` para `owner` (FR-8, BR-6) | Aprobado (RBAC en API) | **Aprobado en API** (`vet 200` en 74 ms, `owner 403`); UI historial en `PlaceholderPage` | `DEF-M1-006` (`feat/I2-eventos-clinicos`) |
| **TC-11** | **UC-09** | Programar pauta de tratamiento (vet) y confirmar dosis (dueño) | Veterinario → Dueño | Clinical ↔ Mobile | `GET /v1/clinical/pets/:id/treatments` | Pauta asociada al evento (`BR-10`), consulta de dosis y confirmación local por dueño (FR-9) | N/A | **Bloqueado (`404`)** | `DEF-M1-006` (vive en rama `feat/K1-treatment-regimen`) |
| **TC-12** | **UC-10** | Acceso directo de emergencia a contacto de la clínica | Dueño | Catalog ↔ Mobile | `GET /v1/catalog/clinic/contact` | Devuelve `phone`, `emergencyPhone`, `whatsapp` sin exigir nueva autenticación (`BR-11`) | N/A | **Parcial** (`200` 69 ms con token; `401` sin sesión en Kubero) | `DEF-M1-004` (corregido en `develop` `4686f0d8`, falta redeploy) |
| **TC-13** | **UC-11** | Selector multi-mascota del dueño | Dueño | Clients-Pets + Clinical ↔ Mobile | `dueno1` (`Polo` y `Luna`) | `GET /v1/clients/me/pets` lista solo mascotas del dueño (`BR-12`); carnets independientes por `petId` | Aprobado | **Aprobado** (`2` mascotas de `Owner One`, carnets independientes `200`) | — |
| **TC-14** | **UC-12** *(Cruce 3)* | **Marcar cita 'realizada' en agenda → calificar en app → ver en reportes** | Vet/Recepción → Dueño → Admin | Scheduling + Web (`ReportsPage`) ↔ Mobile | `PATCH .../status` + `POST .../rating` + `GET .../ratings/summary` | Marcar `completed`, dueño califica 1–5 estrellas una única vez (`BR-13`), admin consulta promedio en Reportes | Aprobado cierre en agenda (`04-agenda.spec.ts`) | **Bloqueado (`404` en `/rating` y `/ratings/summary`)** | `DEF-M1-002` (`realizada` vs `completed`), `DEF-M1-006` (`K2` + `L2`) |
| **TC-15** | **UC-13** | Autenticación de personal clínico y control RBAC en Web y API | Admin / Vet / Recepción / Dueño | Web Panel + Auth + Gateway | Cuentas seed `admin`, `vet`, `reception`, `dueno1` | `owner` rechazado en login del panel (`BR-14`); permisos diferenciados en botones y rutas; API responde `403` en endpoints fuera de rol | Aprobado (`01-login.spec.ts`) | **Aprobado** (`evidencia-01-login-panel.png`, `403` en `owner->/clients` y `vet->POST /pets`) | — |
| **TC-16** | **UC-14** | Editar datos propios del dueño (correo, teléfono, contraseña) sin alterar RUT | Dueño | Clients-Pets + Auth ↔ Mobile | `dueno1` (`GET/PATCH/PUT /v1/clients/me`) | Actualiza `phone` (`200`, restaurado en cleanup), bloquea cambio de `rut` (`403` `BR-15`), `PUT` perfil y contraseña sincronizados | N/A | **Parcial** (`PATCH 200`, rechazo `rut` `403`; `PUT /me` y `PUT /me/password` `404`) | `DEF-M1-006` (implementado en `feat/K3-editar-datos-dueno`) |

---

## 4. Coordinación con Mobile (I1 / I2)

Para el equipo de **4to año (Mobile I1/I2)**, el estado real de integración contra `https://api-vetconecta.inf.uct.cl` al `2026-12-02` es:

1. **Listos y verificados hoy en Kubero**:
   - Login/identidad (`POST /v1/auth/login`, `GET /v1/auth/me`)
   - Mascotas del dueño (`GET /v1/clients/me/pets` con edad calculada `age.displayAge`)
   - Carnet digital (`GET /v1/clinical/pets/:petId/carnet`)
   - Catálogo (`GET /v1/catalog/specialties`, `GET /v1/catalog/vets`) y disponibilidad (`GET /v1/scheduling/availability?specialtyId=...&vetId=...&from=YYYY-MM-DD&to=YYYY-MM-DD`)
   - Contacto de emergencia enviando el JWT vigente (`GET /v1/catalog/clinic/contact` con `Bearer`)
   - Edición de contacto vía `PATCH /v1/clients/me` (verificando protección de `rut` por `BR-15`)
2. **Bloqueados en Kubero hasta que se redespliegue `develop` + ramas pendientes**:
   - **Reservas y citas del dueño (`GET /v1/scheduling/appointments/me`, `POST /v1/scheduling/appointments`)**: bloqueados en Kubero por `DEF-M1-003` (JWT sin `clientId`, ya corregido en `develop`) y por `DEF-M1-005` (`SlotAvailabilityAdapter` en `scheduling-service`, requiere reemplazo del adaptador provisional por validación dinámica sobre `vet_schedules` + `vet_blocks`).
   - **Emergencia sin sesión (`GET /v1/catalog/clinic/contact` público)**: ya corregido en `develop` (`4686f0d8`), pendiente redeploy de imágenes.
   - **Tratamientos (`K1`), Calificaciones (`K2`), Edición PUT + cambio de contraseña (`K3`) y Notificaciones (`H2`)**: responden `404` hasta integrarse a `develop` y publicar nuevas imágenes en `ghcr.io` / Kubero.
   - **Contratos documentados en el repo**: consultar [`infra/docs/security/endpoint-role-matrix.md`](../security/endpoint-role-matrix.md) para el contrato de `refreshToken` (I3) y perfil/contraseña (K3), y [`infra/docs/openapi/openapi.yaml`](../openapi/openapi.yaml).
