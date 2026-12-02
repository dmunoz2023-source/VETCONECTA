-- [M2] Seed de volumen alto para notifications (base notifications_db).
--   psql -U postgres -d notifications_db -v confirm_volume_seed=yes -f infra/db/optimization/volume-seed/notifications.sql
--
-- SOLO para una base de pruebas de rendimiento. Es idempotente y se niega a correr si no se pasa
-- -v confirm_volume_seed=yes (para que un despliegue no lo ejecute por error).
--
-- Volumen: 2.000 usuarios, ~200.000 avisos (user_notifications, 70 % leídos) y ~150.000
-- recordatorios programados (la mayoría ya enviados).
--   Usuario "caliente": 99999999-0000-4000-8000-000000000001 (5.000 avisos, 3.000 recordatorios)
--
-- Los valores son los que escribe el servicio: scheduled_reminders.type = 'appointment'
-- (REMINDER_TYPE_APPOINTMENT) y status ∈ pending | processing | sent | cancelled | error.
-- Un aviso leído tiene is_read = TRUE y read_at con fecha; uno no leído, is_read = FALSE y read_at nulo.

\if :{?confirm_volume_seed}
\else
    \echo 'ABORTADO: este seed carga cientos de miles de filas. Agregue -v confirm_volume_seed=yes en una base de pruebas.'
    \quit
\endif

-- Con esquemas (versión anterior) las tablas están en "notifications"; con bases separadas (X3), en "public".
SET search_path TO notifications, public;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM scheduled_reminders WHERE user_id = '99999999-0000-4000-8000-000000000001') THEN
        RAISE NOTICE 'Seed de volumen ya cargado: no se hace nada.';
        RETURN;
    END IF;

    CREATE TEMP TABLE seed_users ON COMMIT DROP AS
        SELECT md5('user-' || n)::uuid AS user_id, n FROM generate_series(1, 2000) AS n
        UNION ALL
        SELECT '99999999-0000-4000-8000-000000000001'::uuid, 0;

    INSERT INTO scheduled_reminders (type, ref_id, user_id, title, body, fire_at, status)
    SELECT 'appointment', md5('ref-' || u.n || '-' || r)::uuid, u.user_id,
           'Recordatorio de cita', 'Mañana tienes una cita',
           NOW() + ((r - 60) * interval '6 hours'),
           CASE WHEN r < 55 THEN 'sent' WHEN r < 58 THEN 'error' ELSE 'pending' END
    FROM seed_users u
    CROSS JOIN LATERAL generate_series(1, CASE WHEN u.n = 0 THEN 3000 ELSE 75 END) AS r;

    INSERT INTO user_notifications (user_id, type, title, body, is_read, read_at, created_at)
    SELECT u.user_id, 'appointment', 'Aviso ' || a, 'Contenido del aviso ' || a,
           a % 10 < 7,
           CASE WHEN a % 10 < 7 THEN NOW() - (a * interval '1 hour') END,
           NOW() - (a * interval '3 hours')
    FROM seed_users u
    CROSS JOIN LATERAL generate_series(1, CASE WHEN u.n = 0 THEN 5000 ELSE 98 END) AS a;
END
$$;

ANALYZE;
