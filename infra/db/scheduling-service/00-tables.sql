-- ============================================================================
-- infra/db/scheduling-service/00-tables.sql
-- Base de datos: scheduling_db  (propiedad exclusiva de scheduling-service)
-- Esquema: scheduling (coincide con las entidades TypeORM de scheduling-service).
-- Ejecutar conectado a scheduling_db, después de 00-databases.sql.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto" SCHEMA public;

CREATE SCHEMA IF NOT EXISTS scheduling;

CREATE TABLE scheduling.availability_slots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vet_user_id UUID NOT NULL,
    specialty_id UUID NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) CHECK (status IN ('available', 'booked', 'blocked')),
    created_by UUID,
    UNIQUE (vet_user_id, start_time)
);

CREATE TABLE scheduling.vet_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vet_user_id UUID NOT NULL,
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    CHECK (end_time > start_time),
    UNIQUE (vet_user_id, day_of_week, start_time)
);

-- [G3] Bloqueo puntual de agenda. Sin horas, bloquea el día completo.
-- reason es una lista fija; con 'other' se exige notes para explicar el motivo.
CREATE TABLE scheduling.vet_blocks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vet_user_id UUID NOT NULL,
    block_date DATE NOT NULL,
    start_time TIME,
    end_time TIME,
    reason VARCHAR(20) NOT NULL
        CHECK (reason IN ('vacation', 'holiday', 'sick_leave', 'training', 'other')),
    notes VARCHAR(200),
    created_by UUID,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CHECK (
        (start_time IS NULL AND end_time IS NULL)
        OR (start_time IS NOT NULL AND end_time IS NOT NULL AND end_time > start_time)
    ),
    CHECK (reason <> 'other' OR notes IS NOT NULL)
);

CREATE INDEX idx_vet_blocks_vet_date ON scheduling.vet_blocks (vet_user_id, block_date);

CREATE TABLE scheduling.appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slot_id UUID,
    pet_id UUID NOT NULL,
    client_id UUID NOT NULL,
    vet_user_id UUID NOT NULL,
    specialty_id UUID NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) CHECK (status IN ('booked', 'confirmed', 'completed', 'cancelled', 'no_show')),
    channel VARCHAR(20) DEFAULT 'app',
    created_by UUID,
    cancelled_at TIMESTAMPTZ,
    CONSTRAINT fk_appointments_slot FOREIGN KEY (slot_id) REFERENCES scheduling.availability_slots(id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX uq_appointments_vet_start_active
    ON scheduling.appointments (vet_user_id, start_time)
    WHERE status IN ('booked', 'confirmed');

-- [M2] Citas de un veterinario en cualquier estado (agenda). El índice único de arriba es parcial
-- (solo booked/confirmed) y no sirve para realizadas, canceladas ni no asistió.
CREATE INDEX idx_appointments_vet_start ON scheduling.appointments (vet_user_id, start_time);

-- [M2] "Mis citas" del dueño, de la más reciente a la más antigua (GET /scheduling/appointments/me).
CREATE INDEX idx_appointments_client_start ON scheduling.appointments (client_id, start_time DESC);

CREATE TABLE scheduling.ratings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID NOT NULL UNIQUE,
    client_id UUID NOT NULL,
    stars SMALLINT CHECK (stars BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT fk_ratings_appointment FOREIGN KEY (appointment_id) REFERENCES scheduling.appointments(id) ON DELETE CASCADE
);

-- [M2] Listado de calificaciones, de la más reciente a la más antigua (K2). Mismo orden que el
-- ORDER BY created_at DESC, id DESC de RatingsRepository.findPage, para paginar sin ordenar.
CREATE INDEX idx_ratings_created_at ON scheduling.ratings (created_at DESC, id DESC);

CREATE TABLE scheduling.audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id UUID,
    actor_role VARCHAR(20),
    ip VARCHAR(64),
    entity VARCHAR(50),
    action VARCHAR(100),
    entity_id UUID,
    data JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scheduling_user') THEN
        GRANT USAGE ON SCHEMA scheduling TO scheduling_user;
        GRANT ALL ON ALL TABLES IN SCHEMA scheduling TO scheduling_user;
        GRANT ALL ON ALL SEQUENCES IN SCHEMA scheduling TO scheduling_user;
    END IF;
END
$$;
