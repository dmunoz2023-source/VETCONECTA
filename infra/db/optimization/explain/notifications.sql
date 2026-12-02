-- [M2] EXPLAIN ANALYZE de los endpoints de notifications (base notifications_db).
--   psql -U postgres -d notifications_db -f infra/db/optimization/explain/notifications.sql
-- o todos juntos con infra/db/optimization/explain/measure.sh
--
-- "No leído" = is_read = FALSE: es el filtro que usa UserNotificationsRepository (H2, feat/H2-notifications-engine).
-- Recordatorios: type = 'appointment' (REMINDER_TYPE_APPOINTMENT de H1) y las consultas de RemindersRepository
-- (findDue y cancelByRef).

SET search_path TO notifications, public;
\set hot_user '''99999999-0000-4000-8000-000000000001'''

\echo >> Q1 avisos no leidos del usuario, pagina 1 (H2: GET /notifications?read=false)
EXPLAIN (ANALYZE, BUFFERS)
SELECT n.*
FROM user_notifications n
WHERE n.user_id = :hot_user AND n.is_read = FALSE
ORDER BY n.created_at DESC
LIMIT 20 OFFSET 0;

\echo >> Q2 contador de avisos no leidos (badge de la app)
EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*) FROM user_notifications WHERE user_id = :hot_user AND is_read = FALSE;

\echo >> Q3 todos los avisos del usuario, pagina 1
EXPLAIN (ANALYZE, BUFFERS)
SELECT n.*
FROM user_notifications n
WHERE n.user_id = :hot_user
ORDER BY n.created_at DESC
LIMIT 20 OFFSET 0;

\echo >> Q4 despachador - recordatorios pendientes cuya hora ya llego (RemindersRepository.findDue, job cada minuto)
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM scheduled_reminders
WHERE status = 'pending' AND fire_at <= NOW() + interval '3 days'
ORDER BY fire_at ASC
LIMIT 50;

\echo >> Q5 cancelar recordatorios de una cita (RemindersRepository.cancelByRef, DELETE /internal/reminders)
SELECT ref_id AS some_ref FROM scheduled_reminders WHERE type = 'appointment' LIMIT 1 \gset
EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM scheduled_reminders WHERE type = 'appointment' AND ref_id = :'some_ref' AND status = 'pending';
