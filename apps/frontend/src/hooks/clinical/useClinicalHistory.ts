import { useCallback, useEffect, useMemo, useState } from "react";
import { getClinicalHistory, listClinicalEvents, listPetTreatments } from "../../api/clinical.api";
import { getErrorMessage } from "../../api/http/errors";
import type {
  ClinicalEvent,
  ClinicalEventType,
  ClinicalHistoryAppointment,
  ClinicalHistoryEvent,
  ClinicalHistoryMeta,
  ClinicalTreatment,
} from "../../types/clinical.types";
import {
  extractWeightEvolution,
  groupTreatmentsByEvent,
  validateHistoryDateRange,
} from "../../utils/clinicalHistory";
import type { WeightEvolutionSummary } from "../../utils/clinicalHistory";

const DEFAULT_HISTORY_LIMIT = 10;

interface HistoryRequestState {
  requestKey: string | null;
  events: ClinicalHistoryEvent[];
  meta: ClinicalHistoryMeta;
  appointments: ClinicalHistoryAppointment[];
  appointmentsAvailable: boolean;
  error: string | null;
}

interface CompanionRequestState {
  requestKey: string | null;
  treatments: ClinicalTreatment[];
  treatmentsError: string | null;
  carnetEvents: ClinicalEvent[] | null;
}

const EMPTY_META: ClinicalHistoryMeta = {
  total: 0,
  page: 1,
  limit: DEFAULT_HISTORY_LIMIT,
  totalPages: 0,
};

export interface UseClinicalHistoryResult {
  events: ClinicalHistoryEvent[];
  meta: ClinicalHistoryMeta;
  appointments: ClinicalHistoryAppointment[];
  appointmentsAvailable: boolean;
  treatmentsByEvent: Record<string, ClinicalTreatment[]>;
  orphanTreatments: ClinicalTreatment[];
  treatmentsError: string | null;
  weightEvolution: WeightEvolutionSummary;
  type: ClinicalEventType | "";
  from: string;
  to: string;
  page: number;
  limit: number;
  setType: (value: ClinicalEventType | "") => void;
  setFrom: (value: string) => void;
  setTo: (value: string) => void;
  setPage: (page: number) => void;
  clearFilters: () => void;
  hasActiveFilters: boolean;
  dateRangeError: string | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

/**
 * Loads consolidated F3 clinical history (filters + pagination), K1 treatments,
 * and full weight evolution for a pet (L3).
 */
export function useClinicalHistory(
  petId: string,
  limit: number = DEFAULT_HISTORY_LIMIT,
): UseClinicalHistoryResult {
  const [type, setTypeState] = useState<ClinicalEventType | "">("");
  const [from, setFromState] = useState("");
  const [to, setToState] = useState("");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);

  const [historyState, setHistoryState] = useState<HistoryRequestState>({
    requestKey: null,
    events: [],
    meta: { ...EMPTY_META, limit },
    appointments: [],
    appointmentsAvailable: true,
    error: null,
  });

  const [companionState, setCompanionState] = useState<CompanionRequestState>({
    requestKey: null,
    treatments: [],
    treatmentsError: null,
    carnetEvents: null,
  });

  const dateRangeError = validateHistoryDateRange(from, to);
  const hasActiveFilters = Boolean(type || from || to);

  const historyRequestKey =
    petId && !dateRangeError
      ? `${petId}|${type}|${from}|${to}|${page}|${limit}|${version}`
      : null;

  const companionRequestKey = petId ? `${petId}|${version}` : null;

  useEffect(() => {
    if (!historyRequestKey) return;
    let cancelled = false;

    getClinicalHistory(petId, { type, from, to, page, limit })
      .then((response) => {
        if (cancelled) return;
        setHistoryState({
          requestKey: historyRequestKey,
          events: response.data,
          meta: response.meta,
          appointments: response.appointments,
          appointmentsAvailable: response.appointmentsAvailable,
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setHistoryState((prev) => ({
          ...prev,
          requestKey: historyRequestKey,
          error: getErrorMessage(err, "No se pudo cargar el historial clínico."),
        }));
      });

    return () => {
      cancelled = true;
    };
  }, [historyRequestKey, petId, type, from, to, page, limit]);

  useEffect(() => {
    if (!companionRequestKey) return;
    let cancelled = false;

    Promise.allSettled([listPetTreatments(petId, true), listClinicalEvents(petId)]).then(
      ([treatmentsResult, carnetResult]) => {
        if (cancelled) return;
        setCompanionState({
          requestKey: companionRequestKey,
          treatments: treatmentsResult.status === "fulfilled" ? treatmentsResult.value : [],
          treatmentsError:
            treatmentsResult.status === "rejected"
              ? getErrorMessage(treatmentsResult.reason, "No se pudieron cargar los tratamientos.")
              : null,
          carnetEvents: carnetResult.status === "fulfilled" ? carnetResult.value : null,
        });
      },
    );

    return () => {
      cancelled = true;
    };
  }, [companionRequestKey, petId]);

  const setType = useCallback((value: ClinicalEventType | "") => {
    setTypeState(value);
    setPage(1);
  }, []);

  const setFrom = useCallback((value: string) => {
    setFromState(value);
    setPage(1);
  }, []);

  const setTo = useCallback((value: string) => {
    setToState(value);
    setPage(1);
  }, []);

  const clearFilters = useCallback(() => {
    setTypeState("");
    setFromState("");
    setToState("");
    setPage(1);
  }, []);

  const reload = useCallback(() => {
    setVersion((current) => current + 1);
  }, []);

  const { byEvent: treatmentsByEvent, orphan: orphanTreatments } = useMemo(
    () => groupTreatmentsByEvent(companionState.treatments),
    [companionState.treatments],
  );

  const weightEvolution = useMemo(
    () => extractWeightEvolution(companionState.carnetEvents ?? historyState.events),
    [companionState.carnetEvents, historyState.events],
  );

  const loading = Boolean(historyRequestKey && historyState.requestKey !== historyRequestKey);

  return {
    events: historyState.events,
    meta: historyState.meta,
    appointments: historyState.appointments,
    appointmentsAvailable: historyState.appointmentsAvailable,
    treatmentsByEvent,
    orphanTreatments,
    treatmentsError: companionState.treatmentsError,
    weightEvolution,
    type,
    from,
    to,
    page,
    limit,
    setType,
    setFrom,
    setTo,
    setPage,
    clearFilters,
    hasActiveFilters,
    dateRangeError,
    loading,
    error: historyState.error,
    reload,
  };
}
