import { useMemo } from "react";
import { useSpecialties } from "../catalog/useSpecialties";
import { useVets } from "../catalog/useVets";
import { formatVetName } from "../../utils/agenda";
import { useAgendaFilters } from "./useAgendaFilters";
import { useCalendarEvents } from "./useCalendarEvents";

export interface UseSchedulingOptions {
  visibleRange?: { from: string; to: string };
  includeBlocks?: boolean;
}

export interface FilterOption {
  id: string;
  label: string;
}

const DEFAULT_RANGE = { from: "1970-01-01", to: "1970-01-07" };

/** Agenda del panel (I3): catálogo, citas con actualización periódica, bloqueos y filtros. */
export function useScheduling({
  visibleRange = DEFAULT_RANGE,
  includeBlocks = false,
}: UseSchedulingOptions = {}) {
  const { vets, error: vetsError } = useVets();
  const { specialties, error: specialtiesError } = useSpecialties();
  const catalogError = vetsError ?? specialtiesError;

  const { events: allEvents, ...calendar } = useCalendarEvents({
    visibleRange,
    includeBlocks,
    vets,
    specialties,
  });
  const { filteredEvents, ...filters } = useAgendaFilters(allEvents);

  const vetFilterOptions = useMemo<FilterOption[]>(() => {
    const map = new Map<string, string>();
    for (const vet of vets) {
      map.set(vet.userId, formatVetName(vet));
    }
    for (const event of allEvents) {
      if (event.vetId && !map.has(event.vetId)) {
        map.set(event.vetId, event.vetName || event.vetId);
      }
    }
    return Array.from(map, ([id, label]) => ({ id, label }));
  }, [vets, allEvents]);

  const specialtyFilterOptions = useMemo<FilterOption[]>(() => {
    const map = new Map<string, string>();
    for (const specialty of specialties) {
      map.set(specialty.id, specialty.name);
    }
    for (const event of allEvents) {
      if (event.specialtyId && !map.has(event.specialtyId)) {
        map.set(event.specialtyId, event.specialtyName || event.specialtyId);
      }
    }
    return Array.from(map, ([id, label]) => ({ id, label }));
  }, [specialties, allEvents]);

  return {
    events: filteredEvents,
    totalEventsCount: allEvents.length,
    vets,
    specialties,
    vetFilterOptions,
    specialtyFilterOptions,
    catalogError,
    ...calendar,
    ...filters,
  };
}
