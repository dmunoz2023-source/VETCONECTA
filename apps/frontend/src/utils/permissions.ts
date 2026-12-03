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
  /** GET /v1/clinical/pets/{id}/carnet: allowed to owner, vet, reception and admin (M3). */
  viewClinicalHistory: ["vet", "reception", "admin"],
  /** See deactivated pets (?includeInactive=true) and reactivate them with PATCH { active: true } */
  reactivatePet: ["admin"],
  /** POST /v1/clinical/events (I2) */
  registerClinicalEvent: ["vet"],
  /** Configuración de agenda (L1): especialidades, horarios y bloqueos (endpoints de G3). */
  manageAgenda: ["reception", "admin"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

/** Roles que tienen el permiso (para proteger rutas con <ProtectedRoute allowedRoles>). */
export function rolesFor(permission: Permission): readonly Role[] {
  return PERMISSIONS[permission];
}

export function can(role: Role | undefined, permission: Permission): boolean {
  return role !== undefined && (PERMISSIONS[permission] as readonly Role[]).includes(role);
}
