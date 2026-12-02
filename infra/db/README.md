# infra/db

Una base de datos PostgreSQL por microservicio. Los archivos SQL no declaran esquema: `scripts/bootstrap-db.js`
los ejecuta dentro de un esquema por servicio. Cada carpeta tiene el mismo nombre que su servicio en `apps/backend/`
y contiene:

| Archivo | Contenido |
| :--- | :--- |
| `00-tables.sql` | DDL de las tablas, índices y restricciones del servicio |
| `01-seed.sql` | Datos iniciales de desarrollo del servicio |

| Carpeta | Base de datos |
| :--- | :--- |
| `auth-service/` | `auth_db` |
| `clients-pets-service/` | `clients_pets_db` |
| `clinical-records-service/` | `clinical_db` |
| `scheduling-service/` | `scheduling_db` |
| `notifications-service/` | `notifications_db` |
| `clinic-catalog-service/` | `catalog_db` |

## Cómo preparar la base

Desde la raíz del repositorio, con las variables de conexión (el usuario debe poder crear bases y esquemas):

```bash
DB_HOST=localhost DB_PORT=5432 DB_USERNAME=postgres DB_PASSWORD=<clave> node scripts/bootstrap-db.js
```

Para cada servicio crea su base (si falta), su **esquema** (`auth`, `clients_pets`, `clinical`, `scheduling`,
`notifications`, `catalog`) y ejecuta `00-tables.sql` y `01-seed.sql` dentro de ese esquema. Si el esquema ya tiene tablas,
no toca nada, así que se puede repetir. Las variables y opciones están en [`scripts/bootstrap-db.js`](../../scripts/bootstrap-db.js)
y en la [guía de despliegue](../deploy/README.md).

> **No ejecutes los `00-tables.sql` a mano sobre una base nueva.** Esos archivos crean las tablas sin esquema (quedan en
> `public`), pero los servicios las buscan en el esquema propio: el login y el resto de las consultas responderían 500 con
> `relation "auth.users" does not exist`. Si necesitas ejecutarlos con `psql`, crea antes el esquema y antepón
> `SET search_path TO <esquema>, public;`.

`00-databases.sql` (X2) es opcional: crea las seis bases y un rol por servicio con permisos por defecto, útil si quieres
trabajar sin el superusuario. `bootstrap-db.js` crea las bases que falten por sí mismo.

## Reglas

- Ninguna tabla tiene FK hacia otra base de datos. Las referencias entre
  servicios (`user_id`, `pet_id`, `vet_user_id`, ...) son UUID planos y se
  validan por HTTP vía `/internal`.
- Los seeds comparten UUID entre servicios (p. ej. el veterinario
  `55555555-5555-5555-5555-555555555551` existe en `auth_db`, `catalog_db` y
  `scheduling_db`), pero sin FK.
- Contraseña de todos los usuarios de prueba: `Vetconecta2026!`.
