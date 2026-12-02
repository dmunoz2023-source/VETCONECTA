-- ============================================================================
-- infra/db/notifications-service/00-tables.sql
-- Base de datos: notifications_db  (propiedad exclusiva de notifications-service)
-- Esquema: notifications (coincide con la configuración TypeORM de notifications-service).
-- Ejecutar conectado a notifications_db, después de 00-databases.sql.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto" SCHEMA public;

CREATE SCHEMA IF NOT EXISTS notifications;

CREATE TABLE notifications.device_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    token VARCHAR(255) UNIQUE NOT NULL,
    platform VARCHAR(20),
    active BOOLEAN DEFAULT TRUE,
    last_used_at TIMESTAMPTZ
);

CREATE TABLE notifications.scheduled_reminders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type VARCHAR(50),
    ref_id UUID,
    user_id UUID NOT NULL,
    title VARCHAR(150),
    body TEXT,
    fire_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    attempts INT DEFAULT 0,
    last_error TEXT
);

CREATE INDEX idx_reminders_pending_fire_at ON notifications.scheduled_reminders (fire_at) WHERE status = 'pending';

-- [M2] Anular los recordatorios de una cita por tipo y ref_id (cancelByRef, DELETE /internal/reminders).
CREATE INDEX idx_reminders_type_ref ON notifications.scheduled_reminders (type, ref_id);

CREATE TABLE notifications.notification_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reminder_id UUID,
    channel VARCHAR(50),
    provider_response JSONB,
    sent_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT fk_notification_log_reminder FOREIGN KEY (reminder_id) REFERENCES notifications.scheduled_reminders(id) ON DELETE SET NULL
);

-- Centro de avisos del dueño. Lo comparten H1 y H2:
CREATE TABLE notifications.user_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    pet_id UUID,
    reminder_id UUID UNIQUE,
    type VARCHAR(50),
    ref_id UUID,
    title VARCHAR(150),
    body TEXT,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_user_notifications_reminder FOREIGN KEY (reminder_id) REFERENCES notifications.scheduled_reminders(id) ON DELETE SET NULL
);

CREATE INDEX idx_user_notifications_user_created ON notifications.user_notifications (user_id, created_at DESC);
-- [M2] Avisos no leídos del usuario, del más reciente al más antiguo: el listado ?read=false y el contador
-- del badge. Parcial (los leídos son la mayoría) y con created_at para paginar sin ordenar.
CREATE INDEX idx_user_notifications_unread ON notifications.user_notifications (user_id, created_at DESC) WHERE is_read = FALSE;

CREATE TABLE notifications.email_outbox (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient VARCHAR(255),
    template VARCHAR(100),
    data JSONB,
    status VARCHAR(20) DEFAULT 'pending',
    attempts INT DEFAULT 0
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'notifications_user') THEN
        GRANT USAGE ON SCHEMA notifications TO notifications_user;
        GRANT ALL ON ALL TABLES IN SCHEMA notifications TO notifications_user;
        GRANT ALL ON ALL SEQUENCES IN SCHEMA notifications TO notifications_user;
    END IF;
END
$$;
