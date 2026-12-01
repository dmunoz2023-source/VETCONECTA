-- [M2] EXPLAIN ANALYZE de los endpoints de scheduling (base scheduling_db).
--   psql -U postgres -d scheduling_db -f infra/db/optimization/explain/scheduling.sql
-- o todos juntos con infra/db/optimization/explain/measure.sh
--
-- Cada consulta es la que ejecuta el repositorio indicado (TypeORM), con los valores de un caso real.
-- Disponibilidad (G1, GET /v1/scheduling/availability?from=&to=): ya no lee availability_slots; calcula
-- los bloques con tres consultas (Q1 a Q3) y el catálogo. El rango máximo es de 30 días.

SET search_path TO scheduling, public;
\set vet       '''55555555-5555-5555-5555-555555555551'''
SELECT md5('client-7')::uuid AS some_client \gset

\echo >> Q1 disponibilidad - horario semanal del veterinario (VetSchedulesRepository.findByVet)
EXPLAIN (ANALYZE, BUFFERS)
SELECT s.*
FROM vet_schedules s
WHERE s.vet_user_id = :vet
ORDER BY s.day_of_week ASC, s.start_time ASC;

\echo >> Q2 disponibilidad - citas vigentes del veterinario en el rango de 30 dias (AppointmentsRepository.findActiveByVetBetween)
EXPLAIN (ANALYZE, BUFFERS)
SELECT a.*
FROM appointments a
WHERE a.vet_user_id = :vet
  AND a.status IN ('booked', 'confirmed')
  AND a.start_time < NOW() + interval '30 days'
  AND a.end_time   > NOW()
ORDER BY a.start_time ASC;

\echo >> Q3 disponibilidad - bloqueos del veterinario en el rango (VetBlocksRepository.findByVet)
EXPLAIN (ANALYZE, BUFFERS)
SELECT b.*
FROM vet_blocks b
WHERE b.vet_user_id = :vet
  AND b.block_date >= CURRENT_DATE
  AND b.block_date <= CURRENT_DATE + 30
ORDER BY b.block_date ASC, b.start_time ASC;

\echo >> Q4 citas del dueno, pagina 1 (AppointmentsRepository.findByClient, GET /scheduling/appointments/me)
EXPLAIN (ANALYZE, BUFFERS)
SELECT a.*
FROM appointments a
WHERE a.client_id = :'some_client'
ORDER BY a.start_time DESC
LIMIT 20 OFFSET 0;

\echo >> Q5 citas del dueno - total para la paginacion (getManyAndCount)
EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*) FROM appointments a WHERE a.client_id = :'some_client';

\echo >> Q6 agenda de un veterinario - una semana, cualquier estado (agenda del panel, I3)
EXPLAIN (ANALYZE, BUFFERS)
SELECT a.*
FROM appointments a
WHERE a.vet_user_id = :vet
  AND a.start_time >= date_trunc('week', NOW())
  AND a.start_time <  date_trunc('week', NOW()) + interval '7 days'
ORDER BY a.start_time ASC;

\echo >> Q7 agenda de la clinica - un dia, todos los veterinarios (agenda del panel, I3)
EXPLAIN (ANALYZE, BUFFERS)
SELECT a.*
FROM appointments a
WHERE a.start_time >= date_trunc('day', NOW() + interval '3 days')
  AND a.start_time <  date_trunc('day', NOW() + interval '4 days')
ORDER BY a.start_time ASC;

\echo >> Q8 calificaciones - listado por fecha, pagina 1 (K2, RatingsRepository.findPage; sin filtro de veterinario)
EXPLAIN (ANALYZE, BUFFERS)
SELECT r.id, r.appointment_id, r.stars, r.comment, r.created_at, a.vet_user_id, a.start_time
FROM ratings r
INNER JOIN appointments a ON a.id = r.appointment_id
WHERE r.stars IS NOT NULL
ORDER BY r.created_at DESC, r.id DESC
LIMIT 20 OFFSET 0;

\echo >> Q9 calificaciones - listado de un veterinario en los ultimos 30 dias (K2, findPage con filtros)
EXPLAIN (ANALYZE, BUFFERS)
SELECT r.id, r.appointment_id, r.stars, r.comment, r.created_at, a.vet_user_id, a.start_time
FROM ratings r
INNER JOIN appointments a ON a.id = r.appointment_id
WHERE r.stars IS NOT NULL
  AND a.vet_user_id = :vet
  AND r.created_at >= NOW() - interval '30 days'
ORDER BY r.created_at DESC, r.id DESC
LIMIT 20 OFFSET 0;

\echo >> Q10 calificaciones - distribucion de estrellas de la clinica (K2, RatingsRepository.countByStars)
EXPLAIN (ANALYZE, BUFFERS)
SELECT r.stars, COUNT(*) AS count
FROM ratings r
INNER JOIN appointments a ON a.id = r.appointment_id
WHERE r.stars IS NOT NULL
GROUP BY r.stars;
