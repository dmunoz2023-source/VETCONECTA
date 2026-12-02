-- [M2] Índices de scheduling (base scheduling_db), para repetir la medición "después".
--   psql -U postgres -d scheduling_db -f infra/db/optimization/indexes/scheduling.sql
--
-- Los tres primeros ya están en el DDL del servicio (infra/db/scheduling-service/00-tables.sql), que es la
-- fuente de verdad y lo que despliega M5. Este script solo los vuelve a crear después de
-- drop-indexes.sql. Idempotente (IF NOT EXISTS). En una base con tráfico real conviene crearlos con
-- CREATE INDEX CONCURRENTLY, pero ese modo no puede ir dentro de un script transaccional.
--
-- Ya existían y se mantienen: UNIQUE (vet_user_id, start_time) en availability_slots,
-- uq_appointments_vet_start_active (parcial: solo citas vigentes; es lo que usa la disponibilidad, G1)
-- e idx_vet_blocks_vet_date.
--
-- No se crea índice sobre availability_slots: desde G1 la disponibilidad se calcula con el horario del
-- veterinario, sus citas y sus bloqueos, y ya no lee esa tabla.

-- Con esquemas (versión anterior) las tablas están en "scheduling"; con bases separadas (X3), en "public".
SET search_path TO scheduling, public;

-- Agenda de un veterinario (cualquier estado: realizadas, canceladas, no asistió).
-- El índice único parcial solo cubre citas booked/confirmed, por eso no sirve aquí.
CREATE INDEX IF NOT EXISTS idx_appointments_vet_start
    ON appointments (vet_user_id, start_time);

-- "Mis citas" del dueño, de la más reciente a la más antigua.
-- GET /scheduling/appointments/me
CREATE INDEX IF NOT EXISTS idx_appointments_client_start
    ON appointments (client_id, start_time DESC);

-- Listado de calificaciones (K2, RatingsRepository.findPage: ORDER BY created_at DESC, id DESC).
CREATE INDEX IF NOT EXISTS idx_ratings_created_at
    ON ratings (created_at DESC, id DESC);

-- PREPARATORIO, no está en el DDL: agenda de la clínica por día, todos los veterinarios (panel, I3).
-- Hoy ningún repositorio en develop consulta citas solo por fecha; súmelo a 00-tables.sql cuando
-- llegue ese endpoint.
CREATE INDEX IF NOT EXISTS idx_appointments_start
    ON appointments (start_time);

ANALYZE;
