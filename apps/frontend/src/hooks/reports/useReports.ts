import { useCallback } from "react";
import {
  fetchAppointmentsSummary,
  fetchLatestComments,
  fetchRatingSummary,
  fetchReportCatalog,
} from "../../api/reports.api";
import type { NamedOption, ReportFilters, SummaryGroup, VetRating } from "../../types/report.types";
import { useAsync } from "../common/useAsync";

/*
 * [L2] Cada bloque del reporte carga por separado: si uno falla, los demás se siguen viendo.
 */

export function useReportCatalog() {
  return useAsync(fetchReportCatalog, "No se pudieron cargar los veterinarios y especialidades.");
}

/** Promedio general, distribución y últimos comentarios. */
export function useRatingsOverview(filters: ReportFilters) {
  const load = useCallback(async () => {
    const [summary, comments] = await Promise.all([
      fetchRatingSummary(filters),
      fetchLatestComments(filters),
    ]);
    return { summary, comments };
  }, [filters]);

  return useAsync(load, "No se pudieron cargar las valoraciones.");
}

/** Promedio de cada veterinario (o solo del filtrado), del mejor al peor; sin notas, al final. */
export function useVetRatings(filters: ReportFilters, vets: NamedOption[] | undefined) {
  const load = useCallback(async (): Promise<VetRating[] | null> => {
    if (!vets) return null;
    const selected = filters.vetUserId ? vets.filter((vet) => vet.id === filters.vetUserId) : vets;

    const ratings = await Promise.all(
      selected.map(async (vet) => {
        const { average, total } = await fetchRatingSummary({ ...filters, vetUserId: vet.id });
        return { vetUserId: vet.id, name: vet.name, average, total };
      }),
    );

    return ratings.sort(
      (a, b) => (b.average ?? 0) - (a.average ?? 0) || b.total - a.total || a.name.localeCompare(b.name),
    );
  }, [filters, vets]);

  return useAsync(load, "No se pudo calcular el promedio por veterinario.");
}

export function useAppointmentsReport(filters: ReportFilters, groupBy: SummaryGroup) {
  const load = useCallback(() => fetchAppointmentsSummary(filters, groupBy), [filters, groupBy]);

  return useAsync(load, "No se pudieron cargar las métricas de citas.");
}
