# [M2] Optimización de consultas SQL

Revisión con `EXPLAIN (ANALYZE, BUFFERS)` y con el **log de consultas lentas** de las consultas de **carnet,
historial, disponibilidad y agenda** (más calificaciones y avisos), con medición **antes y después** de crear los
índices sobre un seed de volumen alto. Objetivo: carnet y disponibilidad en menos de 2 s en el 95 % de los casos (NFR-1).

## Estructura

```
infra/db/optimization/
├─ volume-seed/   clinical.sql · scheduling.sql · notifications.sql   (datos de prueba de volumen alto)
├─ explain/       clinical.sql · scheduling.sql · notifications.sql · measure.sh   (consultas medidas)
└─ indexes/       clinical.sql · scheduling.sql · notifications.sql · drop-indexes.sql
```

**Los índices permanentes viven en el DDL de cada servicio** (`infra/db/<servicio>/00-tables.sql`), que es lo que
despliega M5: ahí están los 7 índices que agregó M2 y el índice de avisos no leídos rehecho. `indexes/` solo sirve para
repetir la medición: `drop-indexes.sql` vuelve al "antes" y `indexes/<servicio>.sql` los vuelve a crear. Es material de
medición, no una migración.

Cada script se ejecuta contra la base de su servicio (`clinical_db`, `scheduling_db`, `notifications_db`, ver
`00-databases.sql`). Ponen `search_path` al esquema del servicio, así que funcionan con bases separadas (X3) y con la
estructura anterior (un esquema por servicio).

## Cómo repetir la medición

Usar una **base de pruebas de rendimiento**, nunca la de desarrollo ni la de producción: los seeds se niegan a correr
sin `-v confirm_volume_seed=yes`.

```bash
# 1. Crear las tablas con el DDL normal (ya trae los índices) y cargar el volumen.
psql -U postgres -d clinical_db      -f infra/db/clinical-records-service/00-tables.sql
psql -U postgres -d scheduling_db    -f infra/db/scheduling-service/00-tables.sql
psql -U postgres -d notifications_db -f infra/db/notifications-service/00-tables.sql
psql -U postgres -d clinical_db      -v confirm_volume_seed=yes -f infra/db/optimization/volume-seed/clinical.sql
psql -U postgres -d scheduling_db    -v confirm_volume_seed=yes -f infra/db/optimization/volume-seed/scheduling.sql
psql -U postgres -d notifications_db -v confirm_volume_seed=yes -f infra/db/optimization/volume-seed/notifications.sql

# 2. ANTES: quitar los índices de M2 y medir (mediana de 5 corridas por consulta).
for db in clinical_db scheduling_db notifications_db; do
  psql -U postgres -d $db -f infra/db/optimization/indexes/drop-indexes.sql
done
PGUSER=postgres ./infra/db/optimization/explain/measure.sh 5

# 3. DESPUÉS: crear los índices y volver a medir.
psql -U postgres -d clinical_db      -f infra/db/optimization/indexes/clinical.sql
psql -U postgres -d scheduling_db    -f infra/db/optimization/indexes/scheduling.sql
psql -U postgres -d notifications_db -f infra/db/optimization/indexes/notifications.sql
PGUSER=postgres ./infra/db/optimization/explain/measure.sh 5
```

* **Orden de los seeds:** el seed de volumen de scheduling convive con el seed normal (`01-seed.sql`): respeta sus
  filas (`ON CONFLICT DO NOTHING`) y solo crea citas sobre bloques sin cita. Aun así conviene una base propia. Cargar
  el seed normal *después* del de volumen puede chocar con `UNIQUE (vet_user_id, start_time)`.
* `measure.sh` usa `DB_CLINICAL`, `DB_SCHEDULING`, `DB_NOTIFICATIONS` y `PGHOST/PGPORT/PGUSER`. Requiere **Bash 4 o
  superior** (en macOS el Bash por defecto es 3.2: `brew install bash`). Para ver el plan completo de una consulta,
  ejecutar su archivo de `explain/` con `psql`.

## Volumen del seed

| Servicio | Datos |
| --- | --- |
| clinical | 3.000 mascotas × 100 eventos + 1 mascota con 5.000 = **305.000 eventos**, 40.487 tratamientos |
| scheduling | 20 veterinarios × 1 año (L-V, bloques de 15 min) = **208.000 bloques**, **124.539 citas**, 29.148 calificaciones |
| notifications | 2.000 usuarios + 1 con 5.000 avisos = **201.000 avisos** (70 % leídos: `is_read` y `read_at` coherentes), **153.000 recordatorios** |

Los valores coinciden con los del código: `type = 'appointment'` (H1) y estados `pending | processing | sent |
cancelled | error`.

## Las consultas medidas son las reales

Las consultas de `explain/` son las que ejecutan los repositorios; las del carnet y del historial se capturaron con
`logging: ['query']` de TypeORM sobre `ClinicalEventRepository`:

| Endpoint | Consultas que emite |
| --- | --- |
| `GET /clinical/pets/:petId/carnet` | 1 consulta (`find` + `LEFT JOIN vaccination_details`, `ORDER BY date DESC`) |
| `GET /clinical/pets/:petId/history` | 3 consultas (`findAndCount` con relaciones): ids de la página con subconsulta `DISTINCT` y `ORDER BY date DESC, id ASC`, filas por `WHERE id IN (...)` y `COUNT(DISTINCT id)` |
| `GET /scheduling/availability` (G1) | 3 consultas: horario del veterinario, citas vigentes en el rango y bloqueos en el rango. **Ya no lee `availability_slots`** |

## Resultados (mediana de 5 corridas, tiempo de ejecución en PostgreSQL)

Entorno: PostgreSQL 18.6 local en Windows 11, una sola conexión, datos en caché (caliente). Mide solo la base de
datos, no la red ni NestJS. Los tiempos absolutos de otra máquina serán distintos; lo que importa es el cambio de plan.

| Consulta (endpoint) | Antes | Después | Mejora | Plan después |
| --- | ---: | ---: | ---: | --- |
| Citas del dueño, pág. 1 (`GET /scheduling/appointments/me`) | 12,925 ms | 0,028 ms | ~460× | Index Scan `idx_appointments_client_start` |
| Citas del dueño, total para la paginación | 6,812 ms | 0,036 ms | ~190× | Index Only Scan `idx_appointments_client_start` |
| Agenda de un veterinario, una semana (panel, I3) | 46,662 ms | 0,230 ms | ~200× | Bitmap Heap Scan `idx_appointments_vet_start` |
| Agenda de la clínica, un día (panel, I3) | 44,850 ms | 0,109 ms | ~410× | Index Scan `idx_appointments_start` (preparatorio, ver abajo) |
| Calificaciones, listado por fecha, pág. 1 (K2) | 50,181 ms | 0,161 ms | ~310× | Index Scan `idx_ratings_created_at` |
| Calificaciones de un veterinario, últimos 30 días (K2) | 13,009 ms | 1,730 ms | 7,5× | Index Scan `idx_ratings_created_at` |
| Distribución de estrellas (K2, `countByStars`) | 46,000 ms | 53,773 ms | — | agregación total, ver nota 2 |
| Pauta de tratamiento activa (K1) | 3,997 ms | 0,153 ms | ~26× | Bitmap Heap Scan `idx_treatments_pet_start` |
| Tratamientos de un evento (L3) | 1,910 ms | 0,019 ms | ~100× | Index Scan `idx_treatments_event` |
| Tratamientos de los 20 eventos de una página (`= ANY`) | 2,805 ms | 0,080 ms | ~35× | Bitmap Heap Scan `idx_treatments_event` |
| Anular recordatorios por `type` + `ref_id` | 10,579 ms | 0,057 ms | ~185× | Index Scan `idx_reminders_type_ref` |
| Avisos no leídos, pág. 1 (H2) | 0,076 ms | 0,062 ms | — | Index Scan `idx_user_notifications_unread` |
| Contador de avisos no leídos | 0,531 ms | 0,711 ms | — | Index Only Scan `idx_user_notifications_unread` |
| **Disponibilidad** (G1): horario del vet + citas vigentes (30 días) + bloqueos | 0,065 + 0,758 + 0,055 ms | 0,066 + 0,745 + 0,048 ms | — | ya usan `uq_appointments_vet_start_active` e `idx_vet_blocks_vet_date` |
| **Carnet**, mascota normal (100 eventos) | 0,539 ms | 0,450 ms | — | `idx_clinical_events_pet_date` |
| **Carnet**, mascota con 5.000 eventos, sin paginar | 12,788 ms | 16,940 ms | — | Seq Scan, ver nota 1 |
| Historial (3 consultas): ids + filas + total | 0,071 + 0,209 + 1,588 ms | 0,068 + 0,197 + 1,644 ms | — | `idx_clinical_events_pet_date` |
| Despachador de recordatorios | 0,166 ms | 0,152 ms | — | ya usaba `idx_reminders_pending_fire_at` |

Las filas sin mejora no la necesitaban: la diferencia entre "antes" y "después" es ruido de medición (el carnet de la
mascota con 5.000 eventos varía entre 12 y 17 ms entre corridas). Se dejan en la tabla para que se vea que el plan no empeoró.

**NFR-1:** el carnet responde en menos de 1 ms para una mascota normal y en ~15 ms para la peor (5.000 eventos); la
disponibilidad en menos de 1 ms entre sus tres consultas. Ambas, en base de datos, muy por debajo de los 2 s. El p95
de extremo a extremo (HTTP + NestJS + llamada al catálogo para la duración del bloque) lo mide N2 sobre el ambiente
desplegado; este documento cubre solo la parte SQL.

### Historial: las consultas reales de TypeORM

`findAndCount` con relaciones no ejecuta un `LIMIT 20` directo: emite la subconsulta `DISTINCT`, el `IN` y el
`COUNT(DISTINCT id)` sobre el `LEFT JOIN` de la tabla. Se midieron exactamente esas tres (antes se medía un `LIMIT 20` y
un `count(*)` simples). Suman unos **2 ms** para la mascota con 5.000 eventos, así que no hace falta cambiar la
estrategia de carga (`relationLoadStrategy: 'query'`) ni el repositorio.

## Log de consultas lentas

Con `log_min_duration_statement = 10` (todo lo que tarda más de 10 ms) se corrió `measure.sh` tres veces sin los
índices de M2 y tres con ellos:

| | Consultas por encima de 10 ms |
| --- | --- |
| **Antes** | 24 apariciones: agenda del veterinario y de la clínica (40–62 ms), listado y distribución de calificaciones (12–51 ms), citas del dueño (10–16 ms), anular recordatorios (10 ms) y el carnet de la mascota con 5.000 eventos (12–15 ms) |
| **Después** | 6 apariciones: solo la distribución de estrellas (54–62 ms) y el carnet de la mascota con 5.000 eventos (13 ms) |

Para producción conviene dejar `log_min_duration_statement` (p. ej. 200 ms) o `pg_stat_statements` activos durante la
corrida de carga de N2, que es la que mide el tráfico real.

### Notas

1. **El carnet sigue devolviendo todo por defecto.** `GET /clinical/pets/:petId/carnet` mantiene el contrato con la app
   móvil (un arreglo sin `meta`), pero ahora acepta `?page=&limit=` opcionales: con cualquiera de los dos devuelve la
   misma forma de arreglo, solo esa página, y el total en el encabezado `X-Total-Count`. `limit` máximo 50 (10 si solo
   viene `page`). Mobile puede adoptarlo cuando quiera, sin romper la versión actual.
2. **Distribución de estrellas (K2, `countByStars`).** Tarda ~50 ms porque `RatingsRepository.filtered()` siempre hace
   `INNER JOIN appointments`, incluso sin filtrar por veterinario. Sin el join la misma agregación tarda ~5 ms
   (`SELECT stars, COUNT(*) FROM ratings GROUP BY stars`). Recomendación para K2: hacer el join solo cuando venga
   `vetUserId`. Hoy está dentro de NFR-1, pero se encarece con el volumen.
3. **`user_notifications`.** "No leído" es `is_read = FALSE`, el filtro de `UserNotificationsRepository` (H2). La tabla
   también tiene `read_at` (la usa H1); el seed los mantiene coherentes. El índice de X3 era `(user_id)` parcial sin
   fecha; el nuevo es `(user_id, created_at DESC)` parcial y lo reemplaza. A este volumen (el usuario más cargado tiene
   5.000 avisos) la consulta ya era de décimas de milisegundo, así que no hay mejora medible: el cambio evita el
   ordenamiento cuando un usuario acumule muchos avisos sin leer.

## Decisiones sobre los índices

| Índice | Estado | Motivo |
| --- | --- | --- |
| `idx_appointments_vet_start`, `idx_appointments_client_start` | En el DDL | Agenda del veterinario (tarjeta: `citas(veterinario, fecha)`) y "mis citas" (`findByClient`) |
| `idx_ratings_created_at` `(created_at DESC, id DESC)` | En el DDL | Mismo orden que `findPage` de K2: pagina sin ordenar |
| `idx_treatments_pet_start`, `idx_treatments_event`, `idx_treatment_doses_treatment` | En el DDL | Pauta de la mascota (K1), detalle del evento (L3) y borrados en cascada |
| `idx_reminders_type_ref` | En el DDL | `cancelByRef` de H1 |
| `idx_user_notifications_unread` `(user_id, created_at DESC) WHERE is_read = FALSE` | En el DDL, reemplaza al de X3 | Avisos no leídos (tarjeta: `notificacion(usuario, leida)`) |
| `idx_appointments_start` | **Preparatorio**, solo en `indexes/scheduling.sql` | Agenda de la clínica por día: hoy ningún repositorio en `develop` consulta citas solo por fecha. Pasarlo al DDL cuando llegue ese endpoint |
| `idx_treatments_pet_active` (parcial) | **Eliminado** | Con solo el completo, la pauta activa tarda 0,23 ms contra 0,18 ms con el parcial: no justifica un segundo índice que encarece las escrituras |
| `idx_slots_free_by_vet_specialty` | **Eliminado** | Desde G1 la disponibilidad ya no lee `availability_slots` (`findFreeSlots` quedó sin uso) |
| `idx_reminders_user_status` | **Eliminado** | Ningún repositorio de H1 consulta recordatorios por usuario |

## Revisión de consultas N+1 y paginación

Se revisaron los repositorios de `clinical-records-service` y `scheduling-service`:

* **Sin N+1.** Ningún servicio consulta dentro de un bucle: las relaciones (`vaccinationDetails`) se cargan con un solo
  `JOIN` por consulta (`relations`), y las iteraciones de `day-blocks.service.ts` operan en memoria sobre resultados ya
  cargados. La disponibilidad (G1) hace tres consultas por petición, no una por día.
* **Paginados:** historial clínico (`findHistoryByPetId`), citas del dueño (`findByClient`) y, con parámetros
  opcionales, el carnet. La disponibilidad se acota por diseño: el rango `from`-`to` es obligatorio y de máximo 30 días.
* **Riesgo futuro (L3):** si el detalle del historial pidiera los tratamientos con una consulta por evento, serían hasta
  20 por página. Hay que cargarlos con una sola (`WHERE clinical_event_id = ANY($1)`, medida: 0,080 ms) o con
  `relations: { treatments: true }`.
* Los endpoints de agenda de la clínica, calificaciones, avisos y pauta aún no están en `develop`; los índices están
  listos para cuando lleguen (`feat/I3`, `feat/K2`, `feat/H2`, K1) y las consultas medidas son las que sus repositorios generan.

## Fuera del alcance de M2 (para quien tenga X1)

`ClinicalEventRepository.writeAuditEntry` escribe `INSERT INTO clinical.audit_log` a mano y las entidades de clinical y
scheduling tienen `schema: 'clinical'` / `'scheduling'`, mientras que X3 deja las tablas en `public`. Con las bases
separadas esas consultas fallarán hasta que X1 quite el esquema de las entidades y de ese `INSERT`.
