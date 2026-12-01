-- [M2] Índices de notifications (base notifications_db), para repetir la medición "después".
--   psql -U postgres -d notifications_db -f infra/db/optimization/indexes/notifications.sql
--
-- Ya están en el DDL del servicio (infra/db/notifications-service/00-tables.sql), que es la fuente de
-- verdad y lo que despliega M5. Este script solo los vuelve a crear después de drop-indexes.sql.
-- Idempotente.
--
-- Ya existen y se mantienen: idx_reminders_pending_fire_at (parcial, lo usa el despachador) e
-- idx_user_notifications_user_created (todos los avisos del usuario, por fecha).

-- Con esquemas (versión anterior) las tablas están en "notifications"; con bases separadas (X3), en "public".
SET search_path TO notifications, public;

-- Avisos no leídos del usuario (notificacion(usuario_id, leida) del enunciado). "No leído" es
-- is_read = FALSE, el filtro de UserNotificationsRepository (H2). Parcial: los leídos son la mayoría y
-- nunca se piden por este camino. Con created_at para paginar sin ordenar. Reemplaza al índice de X3,
-- que era (user_id) sin fecha.
DROP INDEX IF EXISTS idx_user_notifications_unread;
CREATE INDEX idx_user_notifications_unread
    ON user_notifications (user_id, created_at DESC)
    WHERE is_read = FALSE;

-- Anular los recordatorios de una cita por tipo y ref_id (cancelByRef, DELETE /internal/reminders).
CREATE INDEX IF NOT EXISTS idx_reminders_type_ref
    ON scheduled_reminders (type, ref_id);

ANALYZE;
