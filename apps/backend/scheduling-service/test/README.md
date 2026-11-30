# Pruebas de integración de scheduling-service (J2)

Prueban la reserva de citas de punta a punta (HTTP → controlador → servicio → PostgreSQL) y
verifican que **nunca quedan dos citas activas en el mismo horario de un veterinario** (BR-5).

Solo se sustituyen los servicios externos: la consulta de mascotas (clients-pets), los
recordatorios (notifications) y el catálogo de veterinarios (clinic-catalog) se reemplazan
por dobles en memoria (`helpers/fakes.ts`). La disponibilidad se calcula desde los turnos y
bloqueos cargados en la base, igual que en `GET /v1/scheduling/availability`.
La base de datos es real, porque lo que se prueba es el bloqueo por veterinario y el índice
único parcial `uq_appointments_vet_start_active`.

## Cómo ejecutarlas

1. Crear una base de datos de prueba, **separada de la de desarrollo** y cuyo nombre termine en `_test`:

   ```bash
   createdb -h localhost -U postgres db_vetconecta_test
   psql -h localhost -U postgres -d db_vetconecta_test -c "CREATE EXTENSION IF NOT EXISTS pgcrypto" -c "CREATE SCHEMA scheduling"
   PGOPTIONS="-c search_path=scheduling,public" psql -h localhost -U postgres -d db_vetconecta_test -f infra/db/scheduling-service/00-tables.sql
   ```

   El esquema `scheduling` se crea aparte porque el DDL de `infra/db` deja las tablas en
   `public`, mientras las entidades del servicio usan ese esquema. Si el DDL cambia, hay que
   recrear esta base.

2. Ejecutar desde la raíz del repositorio (Node 24):

   ```bash
   export TEST_DATABASE_URL="postgresql://postgres:CLAVE@localhost:5432/db_vetconecta_test"
   npm run test:e2e --workspace=apps/backend/scheduling-service
   ```

Las pruebas **borran todas las tablas de `scheduling`** antes de cada caso. Por seguridad se
niegan a correr si `TEST_DATABASE_URL` falta o si el nombre de la base no termina en `_test`.

No forman parte de `npm test`, así que el CI no las ejecuta (no tiene PostgreSQL).

## Casos y resultado esperado

Archivo: `citas-conflictos.e2e-spec.ts`.

Salvo que el caso diga otra cosa, ambos veterinarios atienden todos los días de 09:00 a 20:00.
Las horas son locales de la clínica (America/Santiago).

### Disponibilidad publicada [FIX-G2]
| Caso | Resultado esperado |
|---|---|
| Reservar una hora que ofrece `GET /availability`, sin filas en `availability_slots` | 201 con `slotId` nulo. Repetirla responde 409 y la hora desaparece del listado |
| El catálogo no responde | 503, no se crea ninguna cita |
| Veterinario inactivo en el catálogo | 404 |

### Misma hora
| Caso | Resultado esperado |
|---|---|
| Dos reservas al mismo horario del mismo veterinario | La primera responde 201 y la segunda 409 "Horario ya reservado". Queda una sola cita activa |
| Dos reservas a la misma hora con veterinarios distintos | Ambas responden 201 |

### Cita cancelada
| Caso | Resultado esperado |
|---|---|
| Reservar un horario cuya cita fue cancelada | 201. La cita cancelada se conserva (`cancelled`), la nueva queda `booked`, y se anula el recordatorio de la cancelada |

### Hora no reservable
| Caso | Resultado esperado |
|---|---|
| Hora en el pasado | 400, no se crea ninguna cita |
| Fuera del horario del veterinario (sin turno, a mitad de un bloque o de una especialidad que no atiende) | 404 |
| Sobre un bloqueo de día completo | 404, no se crea ninguna cita |
| Sobre un bloqueo de algunas horas | 404, no se crea ninguna cita |

### Validaciones de entrada
| Caso | Resultado esperado |
|---|---|
| `startTime` sin zona horaria | 400 |
| Dueño que reserva con la mascota de otro cliente | 403 (BR-8) |
| Recepción que reserva con la mascota de un cliente | 201 |

### Reservas simultáneas (`Promise.all`)
| Caso | Resultado esperado |
|---|---|
| 20 reservas al mismo bloque | Exactamente una 201 y 19 con 409; una sola cita activa, una sola fila de auditoría y un solo recordatorio programado |
| 8 reservas simultáneas en cada uno de 5 bloques | 5 con 201 y 35 con 409; una cita activa por bloque |
| Mismo horario con dos veterinarios a la vez (3 intentos cada uno) | Una 201 por veterinario y 4 con 409 |
| 5 cancelaciones simultáneas de la misma cita | Una 200 y 4 con 409; no queda ninguna cita activa |

### Solapamiento parcial (bloques de distinta duración)
Cada especialidad divide el turno desde las 09:00 con su duración: consulta 30 min, cirugía 60 min
y control 45 min.

| Caso | Resultado esperado |
|---|---|
| Reservada la cirugía de 13:00–14:00, reservar la consulta de 13:30 (dentro de la anterior) | 409 |
| Reservada la consulta de 13:30, reservar la cirugía de 13:00 (que la contiene) | 409 |
| Reservada la cirugía de 13:00, reservar el control de 12:45–13:30 (se pisan 30 min) | 409 |
| Reservada la cirugía de 13:00–14:00, reservar la consulta de 14:00 (contigua) | 201: tocar el borde no es solapar |
| Mismo solapamiento, pero con otro veterinario | 201 |
| 6 reservas simultáneas que se solapan sin empezar a la misma hora | Solo una 201 y 5 con 409 |

### Cambio de día a medianoche y zona horaria
Solo el veterinario A, con turnos de 22:00–23:30 un día y 00:00–01:30 el siguiente. En Chile, las
23:00 ya son el día siguiente en UTC.

| Caso | Resultado esperado |
|---|---|
| Reservar las 23:00 locales | 201: usa el turno del día local y guarda el instante UTC correcto |
| El mismo instante escrito en UTC o en `+09:00` | 409: es el mismo horario |
| Con una cita de 23:30 a 00:30, reservar el bloque de las 00:00 | 409 |
| Con la misma cita, reservar el bloque de las 00:30, justo cuando termina | 201 |
| La misma hora de reloj (23:00) pero con `+00:00` | 404: es otro instante, sin turno |

La cita que cruza la medianoche se inserta directo en la base, porque un turno no puede cruzar de día.

## Estructura

- `jest-e2e.json`: configuración de jest (usa `@nestjs` v10 del servicio, no el de la raíz).
- `helpers/setup-env.ts`: valida `TEST_DATABASE_URL` y fija las variables de entorno.
- `helpers/app.ts`: levanta la app completa con los servicios externos sustituidos.
- `helpers/db.ts`: limpieza, siembra de turnos y bloqueos, y consultas de comprobación.
- `helpers/fakes.ts` y `helpers/fixtures.ts`: dobles en memoria, datos de ejemplo y cabeceras del Gateway.
