-- [K4] Para bases ya creadas (el arranque solo ejecuta 00-tables.sql si la base está vacía).
ALTER TABLE scheduling.audit_log ADD COLUMN IF NOT EXISTS actor_role VARCHAR(20);
ALTER TABLE scheduling.audit_log ADD COLUMN IF NOT EXISTS ip VARCHAR(64);
ALTER TABLE scheduling.audit_log ADD COLUMN IF NOT EXISTS entity VARCHAR(50);
