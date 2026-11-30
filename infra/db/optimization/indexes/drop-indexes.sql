-- [M2] Vuelve al estado "antes": quita los índices que agregó M2 y deja el de avisos no leídos tal como
-- lo definió X3 (solo user_id). Para repetir la medición, después de crear las tablas con el DDL normal.
-- Se puede ejecutar contra cualquiera de las tres bases: DROP ... IF EXISTS ignora los que no estén.
-- No toca los índices originales (idx_clinical_events_pet_date, idx_reminders_pending_fire_at, ...).

SET search_path TO clinical, scheduling, notifications, public;

DROP INDEX IF EXISTS idx_appointments_vet_start;
DROP INDEX IF EXISTS idx_appointments_start;
DROP INDEX IF EXISTS idx_appointments_client_start;
DROP INDEX IF EXISTS idx_ratings_created_at;
DROP INDEX IF EXISTS idx_treatments_pet_start;
DROP INDEX IF EXISTS idx_treatments_event;
DROP INDEX IF EXISTS idx_treatment_doses_treatment;
DROP INDEX IF EXISTS idx_reminders_type_ref;

DO $$
BEGIN
    IF to_regclass('user_notifications') IS NOT NULL THEN
        DROP INDEX IF EXISTS idx_user_notifications_unread;
        CREATE INDEX idx_user_notifications_unread ON user_notifications (user_id) WHERE is_read = FALSE;
    END IF;
END
$$;
