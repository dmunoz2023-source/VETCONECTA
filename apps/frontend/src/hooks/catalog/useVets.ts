import { listVets } from "../../api/catalog.api";
import type { Vet } from "../../types/agenda.types";
import { useAsync } from "../common/useAsync";

const EMPTY_VETS: Vet[] = [];

/** Veterinarios activos de la clínica (GET /v1/catalog/vets). */
export function useVets() {
  const { data, loading, error } = useAsync(listVets, "No se pudieron cargar los veterinarios.");
  return { vets: data ?? EMPTY_VETS, loading, error };
}
