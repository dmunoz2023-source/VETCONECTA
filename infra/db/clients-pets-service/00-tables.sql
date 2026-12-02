-- ============================================================================
-- infra/db/clients-pets-service/00-tables.sql
-- Base de datos: clients_pets_db  (propiedad exclusiva de clients-pets-service)
-- Esquema: clients_pets (coincide con las entidades TypeORM de clients-pets-service).
-- Ejecutar conectado a clients_pets_db, después de 00-databases.sql.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto" SCHEMA public;
CREATE EXTENSION IF NOT EXISTS "citext" SCHEMA public;

CREATE SCHEMA IF NOT EXISTS clients_pets;

CREATE TABLE clients_pets.clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL,
    rut CITEXT UNIQUE NOT NULL,
    first_name VARCHAR NOT NULL,
    last_name VARCHAR NOT NULL,
    email CITEXT NOT NULL,
    phone VARCHAR,
    address VARCHAR,
    district VARCHAR,
    active BOOLEAN DEFAULT true
);

CREATE TABLE clients_pets.pets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL REFERENCES clients_pets.clients(id) ON DELETE RESTRICT,
    name VARCHAR NOT NULL,
    species VARCHAR NOT NULL,
    breed VARCHAR,
    sex VARCHAR,
    birth_date DATE,
    color VARCHAR,
    microchip VARCHAR,
    photo_url VARCHAR,
    active BOOLEAN DEFAULT true
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'clients_pets_user') THEN
        GRANT USAGE ON SCHEMA clients_pets TO clients_pets_user;
        GRANT ALL ON ALL TABLES IN SCHEMA clients_pets TO clients_pets_user;
        GRANT ALL ON ALL SEQUENCES IN SCHEMA clients_pets TO clients_pets_user;
    END IF;
END
$$;
