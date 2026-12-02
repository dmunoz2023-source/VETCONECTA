-- [M2] Índices de clinical (base clinical_db), para repetir la medición "después".
--   psql -U postgres -d clinical_db -f infra/db/optimization/indexes/clinical.sql
--
-- Estos índices ya están en el DDL del servicio (infra/db/clinical-records-service/00-tables.sql), que es
-- la fuente de verdad y lo que despliega M5. Este script solo los vuelve a crear después de
-- drop-indexes.sql. Idempotente (IF NOT EXISTS).
--
-- Ya existe y se mantiene: idx_clinical_events_pet_date (pet_id, date DESC), el índice de carnet,
-- historial y última visita (clinical_events.mascota_id + fecha del enunciado).

-- Con esquemas (versión anterior) las tablas están en "clinical"; con bases separadas (X3), en "public".
SET search_path TO clinical, public;

-- Pauta de una mascota, activa o histórica (K1: GET /clinical/pets/:petId/treatments, ?todos=true).
CREATE INDEX IF NOT EXISTS idx_treatments_pet_start
    ON treatments (pet_id, start_date DESC);

-- Tratamientos de un evento clínico (detalle del evento en el historial) y borrado en cascada.
CREATE INDEX IF NOT EXISTS idx_treatments_event
    ON treatments (clinical_event_id);

-- Dosis de una pauta (FK sin índice: cada borrado en cascada recorrería toda la tabla).
CREATE INDEX IF NOT EXISTS idx_treatment_doses_treatment
    ON treatment_doses (treatment_id);

ANALYZE;
