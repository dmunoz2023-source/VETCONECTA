-- ============================================================================
-- infra/db/auth-service/00-tables.sql
-- Base de datos: auth_db  (propiedad exclusiva de auth-service)
-- Esquema: auth (coincide con las entidades TypeORM de auth-service).
-- Ejecutar conectado a auth_db, después de 00-databases.sql.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto" SCHEMA public;
CREATE EXTENSION IF NOT EXISTS "citext" SCHEMA public;

CREATE SCHEMA IF NOT EXISTS auth;

CREATE TABLE auth.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email CITEXT UNIQUE NOT NULL,
    password_hash VARCHAR NOT NULL,
    role VARCHAR NOT NULL CHECK (role IN ('owner', 'vet', 'reception', 'admin')),
    status VARCHAR NOT NULL DEFAULT 'active',
    email_verified_at TIMESTAMPTZ,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE auth.refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    token_hash VARCHAR NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    user_agent VARCHAR
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'auth_user') THEN
        GRANT USAGE ON SCHEMA auth TO auth_user;
        GRANT ALL ON ALL TABLES IN SCHEMA auth TO auth_user;
        GRANT ALL ON ALL SEQUENCES IN SCHEMA auth TO auth_user;
    END IF;
END
$$;
