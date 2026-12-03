import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getClinicalHistory, listClinicalEvents, listPetTreatments } from "../../api/clinical.api";
import type { ClinicalHistoryResponse, ClinicalTreatment } from "../../types/clinical.types";
import { useClinicalHistory } from "./useClinicalHistory";

vi.mock("../../api/clinical.api", () => ({
  getClinicalHistory: vi.fn(),
  listPetTreatments: vi.fn(),
  listClinicalEvents: vi.fn(),
}));

const mockedGetHistory = vi.mocked(getClinicalHistory);
const mockedListTreatments = vi.mocked(listPetTreatments);
const mockedListEvents = vi.mocked(listClinicalEvents);

const PET_ID = "33333333-3333-3333-3333-333333333331";

const historyPayload: ClinicalHistoryResponse = {
  data: [
    {
      id: "evt-2",
      type: "consultation",
      date: "2026-11-15T10:00:00.000Z",
      weightKg: 13.5,
      temperatureC: 38.4,
      reason: "Control",
      diagnosis: "Otitis leve",
      notes: "Limpieza ótica",
      nextCheckup: "2026-11-30",
      vaccination: null,
      vet: { id: "vet-1", name: "Ana Pérez" },
    },
  ],
  meta: { total: 2, page: 1, limit: 10, totalPages: 1 },
  appointments: [],
  appointmentsAvailable: true,
};

const treatmentsPayload: ClinicalTreatment[] = [
  {
    id: "tr-1",
    clinicalEventId: "evt-2",
    petId: PET_ID,
    medication: "Gotas óticas",
    dose: "3 gotas",
    route: "Ótica",
    frequencyHours: 12,
    durationDays: 7,
    startDate: "2026-11-15T10:00:00.000Z",
    instructions: "Aplicar en ambos oídos",
    active: true,
  },
];

describe("useClinicalHistory (L3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedGetHistory.mockResolvedValue(historyPayload);
    mockedListTreatments.mockResolvedValue(treatmentsPayload);
    mockedListEvents.mockResolvedValue([
      {
        id: "evt-2",
        petId: PET_ID,
        veterinarianId: "vet-1",
        type: "consultation",
        date: "2026-11-15T10:00:00.000Z",
        weightKg: "13.50",
        temperatureC: null,
        reason: null,
        diagnosis: "Otitis leve",
        notes: "Limpieza ótica",
        nextCheckup: "2026-11-30",
      },
      {
        id: "evt-1",
        petId: PET_ID,
        veterinarianId: "vet-1",
        type: "vaccine",
        date: "2026-10-01T10:00:00.000Z",
        weightKg: "12.00",
        temperatureC: null,
        reason: null,
        diagnosis: null,
        notes: "Rabia",
        nextCheckup: null,
      },
    ]);
  });

  it("loads F3 history, K1 treatments grouped by event, and full weight evolution", async () => {
    const { result } = renderHook(() => useClinicalHistory(PET_ID));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(mockedGetHistory).toHaveBeenCalledWith(PET_ID, {
      type: "",
      from: "",
      to: "",
      page: 1,
      limit: 10,
    });
    expect(mockedListTreatments).toHaveBeenCalledWith(PET_ID, true);
    expect(mockedListEvents).toHaveBeenCalledWith(PET_ID);
    expect(result.current.events).toHaveLength(1);
    expect(result.current.treatmentsByEvent["evt-2"]).toEqual(treatmentsPayload);
    expect(result.current.weightEvolution.points.map((p) => p.weightKg)).toEqual([12, 13.5]);
    expect(result.current.weightEvolution.deltaKg).toBe(1.5);
  });

  it("resets page to 1 when filters change and keeps filters when changing page", async () => {
    const { result } = renderHook(() => useClinicalHistory(PET_ID));
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.setPage(2));
    await waitFor(() =>
      expect(mockedGetHistory).toHaveBeenLastCalledWith(PET_ID, {
        type: "",
        from: "",
        to: "",
        page: 2,
        limit: 10,
      }),
    );

    act(() => result.current.setType("vaccine"));
    await waitFor(() =>
      expect(mockedGetHistory).toHaveBeenLastCalledWith(PET_ID, {
        type: "vaccine",
        from: "",
        to: "",
        page: 1,
        limit: 10,
      }),
    );

    act(() => result.current.setPage(3));
    await waitFor(() =>
      expect(mockedGetHistory).toHaveBeenLastCalledWith(PET_ID, {
        type: "vaccine",
        from: "",
        to: "",
        page: 3,
        limit: 10,
      }),
    );

    act(() => result.current.clearFilters());
    await waitFor(() =>
      expect(mockedGetHistory).toHaveBeenLastCalledWith(PET_ID, {
        type: "",
        from: "",
        to: "",
        page: 1,
        limit: 10,
      }),
    );
  });

  it("sets dateRangeError and skips F3 request when from > to", async () => {
    const { result } = renderHook(() => useClinicalHistory(PET_ID));
    await waitFor(() => expect(result.current.loading).toBe(false));

    const callsBefore = mockedGetHistory.mock.calls.length;
    act(() => {
      result.current.setFrom("2026-12-10");
      result.current.setTo("2026-11-01");
    });

    expect(result.current.dateRangeError).toBe(
      "La fecha inicial no puede ser posterior a la fecha final.",
    );
    expect(mockedGetHistory).toHaveBeenCalledTimes(callsBefore);
  });

  it("keeps history visible and exposes treatmentsError when K1 request fails", async () => {
    mockedListTreatments.mockRejectedValueOnce(new Error("network"));

    const { result } = renderHook(() => useClinicalHistory(PET_ID));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error).toBeNull();
    expect(result.current.events).toHaveLength(1);
    expect(result.current.treatmentsError).toBe("No se pudieron cargar los tratamientos.");
  });
});
