import { useCallback } from "react";
import { getClient } from "../../api/clients.api";
import { getPet } from "../../api/pets.api";
import type { AffectedAppointment } from "../../types/agenda.types";
import { useAsync } from "../common/useAsync";

/** Mascota y dueño de una cita afectada, para que recepción pueda contactarlo. */
export interface AffectedAppointmentContact {
  petName: string | null;
  ownerName: string | null;
  phone: string | null;
  email: string | null;
}

export type AffectedAppointmentContacts = Record<string, AffectedAppointmentContact>;

/** Ejecuta `fetch` una vez por id distinto; un id que falla (404, 403...) queda en null. */
async function fetchEach<T>(ids: string[], fetch: (id: string) => Promise<T>): Promise<Map<string, T | null>> {
  const unique = [...new Set(ids)];
  const results = await Promise.all(unique.map((id) => fetch(id).catch(() => null)));
  return new Map(unique.map((id, i) => [id, results[i]]));
}

/**
 * scheduling-service solo devuelve `petId` y `clientId` de las citas afectadas por un bloqueo;
 * el nombre de la mascota y los datos del dueño se piden a clients-pets-service
 * (GET /v1/pets/{id} y GET /v1/clients/{id}, permitidos a reception y admin).
 */
export function useAffectedAppointmentContacts(appointments: AffectedAppointment[]) {
  const load = useCallback(async (): Promise<AffectedAppointmentContacts> => {
    const [pets, clients] = await Promise.all([
      fetchEach(appointments.map((a) => a.petId), getPet),
      fetchEach(appointments.map((a) => a.clientId), getClient),
    ]);

    return Object.fromEntries(
      appointments.map((a) => {
        const client = clients.get(a.clientId);
        return [
          a.id,
          {
            petName: pets.get(a.petId)?.name ?? null,
            ownerName: client ? `${client.firstName} ${client.lastName}` : null,
            phone: client?.phone ?? null,
            email: client?.email ?? null,
          },
        ];
      }),
    );
  }, [appointments]);

  const { data, loading } = useAsync(load, "No se pudieron cargar los datos de las citas.");
  return { contacts: data ?? {}, loading };
}
