-- ============================================================================
-- infra/db/clinic-catalog-service/00-tables.sql
-- Base de datos: catalog_db  (propiedad exclusiva de clinic-catalog-service)
-- Esquema: catalog (coincide con las entidades TypeORM de clinic-catalog-service).
-- Ejecutar conectado a catalog_db, después de 00-databases.sql.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto" SCHEMA public;

CREATE SCHEMA IF NOT EXISTS catalog;

CREATE TABLE catalog.clinic (
    id INT PRIMARY KEY DEFAULT 1,
    name VARCHAR NOT NULL,
    rut VARCHAR NOT NULL,
    address VARCHAR,
    district VARCHAR,
    phone VARCHAR,
    emergency_phone VARCHAR NOT NULL,
    whatsapp VARCHAR,
    email VARCHAR,
    schedule JSONB,
    lat DECIMAL,
    lng DECIMAL
);

CREATE TABLE catalog.specialties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR UNIQUE NOT NULL,
    duration_minutes INT NOT NULL,
    active BOOLEAN DEFAULT true
);

CREATE TABLE catalog.vets (
    user_id UUID PRIMARY KEY,
    first_name VARCHAR NOT NULL,
    last_name VARCHAR NOT NULL,
    professional_license VARCHAR,
    photo_url VARCHAR,
    active BOOLEAN DEFAULT true
);

CREATE TABLE catalog.vet_specialties (
    vet_user_id UUID NOT NULL REFERENCES catalog.vets(user_id) ON DELETE CASCADE,
    specialty_id UUID NOT NULL REFERENCES catalog.specialties(id) ON DELETE CASCADE,
    PRIMARY KEY (vet_user_id, specialty_id)
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'catalog_user') THEN
        GRANT USAGE ON SCHEMA catalog TO catalog_user;
        GRANT ALL ON ALL TABLES IN SCHEMA catalog TO catalog_user;
        GRANT ALL ON ALL SEQUENCES IN SCHEMA catalog TO catalog_user;
    END IF;
END
$$;
