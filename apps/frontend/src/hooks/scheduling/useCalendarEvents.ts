import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getClient } from "../../api/clients.api";
import { getPet } from "../../api/pets.api";
import {
  cancelAppointment,
  createPhoneBooking,
  fetchAppointments,
  listVetBlocks,
  updateAppointmentStatus,
} from "../../api/scheduling.api";
import type { AttendanceStatus } from "../../api/scheduling.api";
import { getErrorMessage } from "../../api/http/errors";
import type { Specialty, Vet } from "../../types/agenda.types";
import type { ClientDetail } from "../../types/client.types";
import type { Pet } from "../../types/pet.types";
import type { CalendarEvent, NewBookingPayload } from "../../types/scheduling.types";
import { formatVetName } from "../../utils/agenda";
import { vetBlockToCalendarEvent } from "../../utils/scheduling";
import { usePolling } from "../common/usePolling";

const POLLING_INTERVAL_MS = 30_000;
const DEFAULT_TITLE = "Cita";

export interface UseCalendarEventsOptions {
  visibleRange: { from: string; to: string };
  includeBlocks: boolean;
  vets: Vet[];
  specialties: Specialty[];
}

interface BlocksState {
  key: string;
  items: CalendarEvent[];
}

async function fetchMissing<T>(
  ids: string[],
  cache: Map<string, T | null>,
  loader: (id: string) => Promise<T>,
): Promise<void> {
  const missing = [...new Set(ids)].filter((id) => id && !cache.has(id));
  if (missing.length === 0) return;

  const results = await Promise.all(
    missing.map(async (id) => {
      try {
        return [id, await loader(id)] as const;
      } catch {
        return [id, null] as const;
      }
    }),
  );

  for (const [id, value] of results) {
    cache.set(id, value);
  }
}

function applyCatalogNames(
  event: CalendarEvent,
  vetMap: Map<string, Vet>,
  specialtyMap: Map<string, Specialty>,
): CalendarEvent {
  const vet = event.vetId ? vetMap.get(event.vetId) : undefined;
  const specialty = event.specialtyId ? specialtyMap.get(event.specialtyId) : undefined;

  const vetName = event.vetName || (vet ? formatVetName(vet) : "");
  const specialtyName = event.specialtyName || specialty?.name || "";
  const composedTitle = [specialtyName, event.patientName].filter(Boolean).join(" - ");
  const title =
    event.title && event.title !== DEFAULT_TITLE
      ? event.title
      : composedTitle || event.title || DEFAULT_TITLE;

  if (vetName === event.vetName && specialtyName === event.specialtyName && title === event.title) {
    return event;
  }
  return { ...event, vetName, specialtyName, title };
}

/**
 * Citas de la agenda con actualización periódica, enriquecimiento desde catálogo/clientes,
 * bloqueos horarios para recepción/admin, reserva telefónica, cierre y cancelación.
 */
export function useCalendarEvents({
  visibleRange,
  includeBlocks,
  vets,
  specialties,
}: UseCalendarEventsOptions) {
  const [appointments, setAppointments] = useState<CalendarEvent[]>([]);
  const [blocksState, setBlocksState] = useState<BlocksState>({ key: "", items: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const petCacheRef = useRef<Map<string, Pet | null>>(new Map());
  const clientCacheRef = useRef<Map<string, ClientDetail | null>>(new Map());

  const enrichBatch = useCallback(async (items: CalendarEvent[]): Promise<CalendarEvent[]> => {
    const petIdsToLoad = items
      .filter((item) => item.petId && !item.patientName)
      .map((item) => item.petId as string);
    const clientIdsToLoad = items
      .filter((item) => item.clientId && !item.clientName)
      .map((item) => item.clientId as string);

    await Promise.all([
      fetchMissing(petIdsToLoad, petCacheRef.current, getPet),
      fetchMissing(clientIdsToLoad, clientCacheRef.current, (id) => getClient(id)),
    ]);

    return items.map((item) => {
      const pet = item.petId ? petCacheRef.current.get(item.petId) : null;
      const client = item.clientId ? clientCacheRef.current.get(item.clientId) : null;
      const patientName = item.patientName || pet?.name || "";
      const clientName =
        item.clientName || (client ? `${client.firstName} ${client.lastName}`.trim() : "");
      const phone = item.phone || client?.phone || "";
      return { ...item, patientName, clientName, phone };
    });
  }, []);

  const refresh = useCallback(async () => {
    try {
      const raw = await fetchAppointments();
      const enriched = await enrichBatch(raw);
      setAppointments(enriched);
      setError(null);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "No se pudieron cargar las citas."));
    } finally {
      setLoading(false);
    }
  }, [enrichBatch]);

  usePolling(refresh, POLLING_INTERVAL_MS);

  const { from, to } = visibleRange;
  const blocksKey =
    includeBlocks && vets.length > 0
      ? `${from}|${to}|${vets.map((vet) => vet.userId).join(",")}`
      : "";

  useEffect(() => {
    if (!blocksKey) return;

    let cancelled = false;

    void Promise.all(
      vets.map(async (vet) => {
        try {
          const items = await listVetBlocks(vet.userId, { from, to });
          const vetName = formatVetName(vet);
          return items.map((block) => vetBlockToCalendarEvent(block, vetName));
        } catch {
          return [];
        }
      }),
    ).then((groups) => {
      if (!cancelled) {
        setBlocksState({ key: blocksKey, items: groups.flat() });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [blocksKey, from, to, vets]);

  const vetMap = useMemo(() => new Map(vets.map((vet) => [vet.userId, vet])), [vets]);
  const specialtyMap = useMemo(
    () => new Map(specialties.map((specialty) => [specialty.id, specialty])),
    [specialties],
  );

  const events = useMemo(() => {
    const resolvedAppointments = appointments.map((event) =>
      applyCatalogNames(event, vetMap, specialtyMap),
    );
    const activeBlocks =
      blocksKey && blocksState.key === blocksKey ? blocksState.items : [];
    return [...resolvedAppointments, ...activeBlocks];
  }, [appointments, blocksKey, blocksState, vetMap, specialtyMap]);

  const setStatus = (id: string, status: CalendarEvent["status"]) =>
    setAppointments((prev) => prev.map((event) => (event.id === id ? { ...event, status } : event)));

  /** Ejecuta un cambio en el backend; si falla, informa y relanza para que el modal no se cierre. */
  const runAction = async (request: Promise<void>, apply: () => void, failMessage: string) => {
    setActionError(null);
    try {
      await request;
      apply();
    } catch (err: unknown) {
      const message = getErrorMessage(err, failMessage);
      setActionError(message);
      throw new Error(message, { cause: err });
    }
  };

  const addBooking = async (payload: NewBookingPayload) => {
    const created = await createPhoneBooking(payload);
    const [enriched] = await enrichBatch([created]);
    setAppointments((prev) => {
      if (prev.some((item) => item.id === enriched.id)) return prev;
      return [...prev, enriched];
    });
    void refresh();
  };

  const changeStatus = (id: string, status: AttendanceStatus) =>
    runAction(
      updateAppointmentStatus(id, status),
      () => setStatus(id, status),
      "No se pudo actualizar el estado de la cita.",
    );

  const cancel = (id: string) =>
    runAction(
      cancelAppointment(id),
      () => setStatus(id, "cancelada"),
      "No se pudo cancelar la cita.",
    );

  const dismissActionError = () => setActionError(null);

  return {
    events,
    loading,
    error,
    actionError,
    dismissActionError,
    refresh,
    addBooking,
    changeStatus,
    cancel,
  };
}
