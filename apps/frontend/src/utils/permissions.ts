import type { Role } from "../types/auth.types";

/**
 * Panel actions by role (BR-14 and the endpoint table of clients-pets-service).
 * Buttons are hidden in the UI; the API still answers 403 if attempted.
 */
const PERMISSIONS = {
  /** POST /v1/pets */
  createPet: ["reception", "admin"],
  /** PATCH /v1/pets/{id} */
  editPet: ["reception", "admin", "vet"],
  /** DELETE /v1/pets/{id} (soft delete) */
  deactivatePet: ["admin"],
  /** DELETE /v1/clients/{id} (X5): soft delete of a client, admin only; the API rejects it with 409 if the client has active pets. */
  deactivateClient: ["admin"],
  /** GET /v1/clinical/pets/{id}/carnet: allowed to owner, vet, reception and admin (M3). */
  viewClinicalHistory: ["vet", "reception", "admin"],
  /** See deactivated pets (?includeInactive=true) and reactivate them with PATCH { active: true } */
  reactivatePet: ["admin"],
  /** POST /v1/clinical/events (I2) */
  registerClinicalEvent: ["vet"],
  /** Configuración de agenda (L1): especialidades, horarios y bloqueos (endpoints de G3). */
  manageAgenda: ["reception", "admin"],
  /** POST /v1/scheduling/appointments: reserva manual/telefónica desde el panel (G2). */
  bookAppointment: ["reception", "admin"],
  /** PATCH /v1/scheduling/appointments/{id}/cancel (G2). */
  cancelAppointment: ["reception", "admin"],
  /** PATCH /v1/scheduling/appointments/{id}/status: vet solo sobre sus propias citas (G2). */
  updateAppointmentStatus: ["vet", "reception", "admin"],
  /** Panel de reportes y valoraciones (L2): resúmenes de scheduling, solo admin. */
  viewReports: ["admin"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

/** Roles that have the permission (to protect routes with <ProtectedRoute allowedRoles>). */
export function rolesFor(permission: Permission): readonly Role[] {
  return PERMISSIONS[permission];
}

export function can(role: Role | undefined, permission: Permission): boolean {
  return role !== undefined && (PERMISSIONS[permission] as readonly Role[]).includes(role);
}
