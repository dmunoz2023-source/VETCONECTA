import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "../../types/scheduling.types";
import { useAgendaFilters } from "./useAgendaFilters";

/** [FIX-M1] Cita sin nombres, como puede llegar si un campo de texto falta. */
const withoutNames = {
  id: "appt-1",
  vetId: "vet-1",
  specialtyId: "spec-1",
  start: new Date("2026-12-03T12:00:00Z"),
  end: new Date("2026-12-03T12:30:00Z"),
  status: "reservada",
  title: "Control",
} as CalendarEvent;

describe("useAgendaFilters", () => {
  it("buscar texto no falla si una cita no trae patientName, clientName ni vetName", () => {
    const { result } = renderHook(() => useAgendaFilters([withoutNames]));

    act(() => result.current.setSearchQuery("contr"));
    expect(result.current.filteredEvents).toEqual([withoutNames]);

    act(() => result.current.setSearchQuery("firulais"));
    expect(result.current.filteredEvents).toEqual([]);
  });
});
