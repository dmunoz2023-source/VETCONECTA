# M4 — Revisión de `clinic-catalog-service`

Revisor: Maximiliano Solis De Ovando. Módulo de otro integrante. Base: `develop` (`1db2e746`).

## Checklist
| Criterio | Resultado |
|---|---|
| SOLID y capas controller → service → repository | Cumple, salvo `clinic` (corregido) |
| Nombres claros | Cumple |
| Duplicación | Había una guarda duplicada (corregida) |
| Manejo de errores | Cumple en general; ver pendientes |
| Pruebas | Se agregaron las de `ClinicService` y del DTO de especialidad |
| Lint | No existía; se activó en este servicio |

## Corregido en este PR
| Severidad | Hallazgo | Cambio |
|---|---|---|
| Media | `internal/guards/internal-key.guard.ts` duplicaba la guarda de `libs/shared` | Se usa la compartida y se borra la copia |
| Media | `ClinicService` usaba el repositorio de TypeORM directo | Nuevo `ClinicRepository` |
| Media | El nombre de una especialidad admitía solo espacios o espacios sobrantes (duplicados) | Se recorta antes de validar |
| Baja | Comentario apuntaba a `infra/db/01-tables.sql`, que no existe | Ruta corregida |
| Baja | Sin lint | `eslint.config.mjs` y script `lint` (el CI ya lo ejecuta) |

## Pendiente (no se cambia aquí)
1. **Condición de carrera:** dos peticiones simultáneas que creen la misma especialidad o asignen la misma a un veterinario pasan la comprobación previa; la segunda choca con la restricción de la base y responde 500 en vez de 409.
2. **Datos de más:** `GET /v1/catalog/vets` devuelve la entidad completa, incluida la matrícula profesional, también al rol `owner`. Conviene un DTO de respuesta.
3. **Formato:** el repositorio no tiene Prettier; se necesita una decisión del equipo.
4. **Lint del resto del backend:** los otros servicios siguen sin script `lint`.

## Nota sobre la clave interna
La guarda compartida lee `INTERNAL_API_KEY` y, si no existe, `INTERNAL_KEY`. Si se definen las dos, deben tener el mismo valor, porque `scheduling-service` envía `INTERNAL_KEY`. El despliegue solo define `INTERNAL_KEY`.
