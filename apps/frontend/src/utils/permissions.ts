import type { Role } from "../types/auth.types";

/**
 * Acciones del panel según el rol (BR-14 y tabla de endpoints de clients-pets-service).
 * Los botones se ocultan en la interfaz; la API igual responde 403 si se intenta.
 */
const PERMISSIONS = {
  /** POST /v1/pets */
  createPet: ["reception", "admin"],
  /** PATCH /v1/pets/{id} */
  editPet: ["reception", "admin", "vet"],
  /** DELETE /v1/pets/{id} (baja lógica) */
  deactivatePet: ["admin"],
  /** Ver mascotas dadas de baja (?includeInactive=true) y reactivarlas con PATCH { active: true } */
  reactivatePet: ["admin"],
  /** POST /v1/clinical/events (I2) */
  registerClinicalEvent: ["vet"],
  /** Panel de reportes y valoraciones (L2): resúmenes de scheduling, solo admin. */
  viewReports: ["admin"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

/** Roles que tienen el permiso (para proteger rutas con <ProtectedRoute allowedRoles>). */
export function rolesFor(permission: Permission): readonly Role[] {
  return PERMISSIONS[permission];
}

export function can(role: Role | undefined, permission: Permission): boolean {
  return role !== undefined && (PERMISSIONS[permission] as readonly Role[]).includes(role);
}
