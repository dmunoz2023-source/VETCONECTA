import { useCallback } from "react";
import { listPets } from "../../api/pets.api";
import type { PetsQuery, PetsResult } from "../../types/pet.types";
import type { PageQuery } from "../common/usePagedRequest";
import { usePagedRequest } from "../common/usePagedRequest";

const EMPTY_RESULT: PetsResult = { pets: [], total: 0 };

/**
 * Listado de pacientes con búsqueda por dueño y paginación por dueño (ver listPets).
 * Con `includeInactive` (solo admin) también trae las mascotas dadas de baja.
 */
export function usePets({ includeInactive = false, ...query }: PetsQuery) {
  const fetchPage = useCallback(
    (page: PageQuery) => listPets({ ...page, includeInactive }),
    [includeInactive],
  );
  const { result, loading, error } = usePagedRequest(
    fetchPage,
    query,
    EMPTY_RESULT,
    "No se pudieron cargar los pacientes.",
  );

  return { pets: result.pets, total: result.total, loading, error };
}
