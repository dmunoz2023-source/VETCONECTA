import { useCallback } from "react";
import { getOwner } from "../../api/clients.api";
import { deactivatePet, getPet, reactivatePet } from "../../api/pets.api";
import type { Pet } from "../../types/pet.types";
import { useAsync } from "../common/useAsync";

/** GET /v1/pets/{id} does not include the owner, so it is requested separately with GET /v1/clients/{id}. */
async function loadPetWithOwner(id: string): Promise<Pet> {
  const pet = await getPet(id);
  return { ...pet, client: await getOwner(pet.clientId) };
}

/** A pet's file with its owner, its soft delete (DELETE /v1/pets/{id}) and its reactivation. */
export function usePet(id: string) {
  const load = useCallback(() => loadPetWithOwner(id), [id]);
  const { data: pet, error, loading, reload } = useAsync(load, "No se pudo cargar la ficha del paciente.");

  /** Deactivates the pet. If the API fails, the promise rejects so the screen shows the error. */
  const deactivate = useCallback(() => deactivatePet(id), [id]);

  /** Reactiva la mascota (PATCH { active: true }) y vuelve a cargar la ficha. Si falla, la promesa se rechaza. */
  const reactivate = useCallback(async () => {
    await reactivatePet(id);
    reload();
  }, [id, reload]);

  return { pet, error, loading, deactivate, reactivate };
}
