-- [M2] EXPLAIN ANALYZE de los endpoints de clinical (base clinical_db).
--   psql -U postgres -d clinical_db -f infra/db/optimization/explain/clinical.sql
-- o todos juntos con infra/db/optimization/explain/measure.sh
--
-- Las consultas del carnet y del historial son las que TypeORM emite de verdad (se capturaron con
-- logging: ['query'] sobre ClinicalEventRepository); las columnas se acortan, la forma es la misma.
-- Mascota "caliente" (5.000 eventos) = peor caso; mascota normal (100 eventos) = caso típico.

SET search_path TO clinical, public;
\set hot_pet   '''aaaaaaaa-0000-4000-8000-000000000001'''
SELECT md5('pet-1')::uuid AS normal_pet \gset

\echo >> Q1 carnet - mascota normal (GET /clinical/pets/:petId/carnet, find + relations)
EXPLAIN (ANALYZE, BUFFERS)
SELECT e.*, vd.*
FROM clinical_events e
LEFT JOIN vaccination_details vd ON vd.clinical_event_id = e.id
WHERE e.pet_id = :'normal_pet'
ORDER BY e.date DESC;

\echo >> Q2 carnet - mascota caliente (5.000 eventos, sin paginar)
EXPLAIN (ANALYZE, BUFFERS)
SELECT e.*, vd.*
FROM clinical_events e
LEFT JOIN vaccination_details vd ON vd.clinical_event_id = e.id
WHERE e.pet_id = :hot_pet
ORDER BY e.date DESC;

\echo >> Q3 historial 1/3 - ids de la pagina (findAndCount: subconsulta DISTINCT sobre el LEFT JOIN, GET /clinical/pets/:petId/history)
EXPLAIN (ANALYZE, BUFFERS)
SELECT DISTINCT d.e_id, d.e_date
FROM (
    SELECT e.id AS e_id, e.pet_id AS e_pet_id, e.type AS e_type, e.date AS e_date, e.notes AS e_notes, vd.id AS vd_id, vd.vaccine AS vd_vaccine
    FROM clinical_events e
    LEFT JOIN vaccination_details vd ON vd.clinical_event_id = e.id
    WHERE e.pet_id = :hot_pet
) d
ORDER BY d.e_date DESC, d.e_id ASC
LIMIT 20 OFFSET 0;

\echo >> Q4 historial 2/3 - filas de esos 20 ids (WHERE id IN (...))
SELECT array_agg(id) AS page_ids FROM (SELECT id FROM clinical_events WHERE pet_id = :hot_pet ORDER BY date DESC, id ASC LIMIT 20) t \gset
EXPLAIN (ANALYZE, BUFFERS)
SELECT e.*, vd.*
FROM clinical_events e
LEFT JOIN vaccination_details vd ON vd.clinical_event_id = e.id
WHERE e.pet_id = :hot_pet AND e.id = ANY(:'page_ids'::uuid[])
ORDER BY e.date DESC;

\echo >> Q5 historial 3/3 - total para la paginacion (COUNT(DISTINCT id) sobre el LEFT JOIN)
EXPLAIN (ANALYZE, BUFFERS)
SELECT COUNT(DISTINCT e.id)
FROM clinical_events e
LEFT JOIN vaccination_details vd ON vd.clinical_event_id = e.id
WHERE e.pet_id = :hot_pet;

\echo >> Q6 historial con filtros de tipo y fecha, pagina 1 (L3: aun sin endpoint)
EXPLAIN (ANALYZE, BUFFERS)
SELECT e.*
FROM clinical_events e
WHERE e.pet_id = :hot_pet
  AND e.type = 'vaccine'
  AND e.date >= NOW() - interval '1 year'
ORDER BY e.date DESC
LIMIT 20;

\echo >> Q7 pauta de tratamiento activa (K1: GET /clinical/pets/:petId/treatments)
EXPLAIN (ANALYZE, BUFFERS)
SELECT t.*
FROM treatments t
WHERE t.pet_id = :hot_pet AND t.active = TRUE
ORDER BY t.start_date DESC;

\echo >> Q8 tratamientos de un evento (detalle del evento, L3)
SELECT id AS some_event FROM clinical_events WHERE pet_id = :hot_pet AND type = 'consultation' LIMIT 1 \gset
EXPLAIN (ANALYZE, BUFFERS)
SELECT t.* FROM treatments t WHERE t.clinical_event_id = :'some_event';

\echo >> Q9 tratamientos de los 20 eventos de una pagina (L3: una sola consulta con = ANY, en vez de 20)
EXPLAIN (ANALYZE, BUFFERS)
SELECT t.* FROM treatments t WHERE t.clinical_event_id = ANY(:'page_ids'::uuid[]);
