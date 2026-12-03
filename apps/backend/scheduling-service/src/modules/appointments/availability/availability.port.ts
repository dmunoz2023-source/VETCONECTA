/** Bloque de atencion que se puede reservar. */
export interface AvailableBlock {
  startTime: Date;
  endTime: Date;
  /** NULL cuando el bloque se calcula desde los horarios semanales (G1/G3). */
  slotId: string | null;
}

/**
 * [G2] Punto de union con la disponibilidad (G1/G3). G2 solo necesita saber si
 * "este veterinario atiende esta especialidad a esta hora".
 */
export abstract class AvailabilityPort {
  /** Devuelve el bloque reservable que empieza exactamente en startTime, o null. */
  abstract findBlock(
    vetUserId: string,
    specialtyId: string,
    startTime: Date,
  ): Promise<AvailableBlock | null>;
}
