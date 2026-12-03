import { describe, expect, it } from "vitest";
import type { VetBlock } from "../types/agenda.types";
import type { CalendarEvent } from "../types/scheduling.types";
import {
  formatLocalYmd,
  getStatusMeta,
  isActiveAppointmentStatus,
  layoutOverlappingEvents,
  parseLocalDateTime,
  vetBlockToCalendarEvent,
} from "./scheduling";

function makeEvent(id: string, startHour: number, startMin: number, endHour: number, endMin: number): CalendarEvent {
  return {
    id,
    title: id,
    patientName: "Luna",
    clientName: "Ana",
    phone: "",
    vetId: "v1",
    vetName: "Dr. Silva",
    specialtyId: "esp1",
    specialtyName: "Medicina",
    start: new Date(2026, 11, 3, startHour, startMin, 0, 0),
    end: new Date(2026, 11, 3, endHour, endMin, 0, 0),
    status: "confirmada",
  };
}

describe("utils/scheduling", () => {
  it("parseLocalDateTime y formatLocalYmd conservan la fecha local sin corrimiento UTC", () => {
    const date = parseLocalDateTime("2026-12-03", "09:30");
    expect(formatLocalYmd(date)).toBe("2026-12-03");
    expect(date.getHours()).toBe(9);
    expect(date.getMinutes()).toBe(30);
  });

  it("isActiveAppointmentStatus solo es true para reservada y confirmada", () => {
    expect(isActiveAppointmentStatus("reservada")).toBe(true);
    expect(isActiveAppointmentStatus("confirmada")).toBe(true);
    expect(isActiveAppointmentStatus("realizada")).toBe(false);
    expect(isActiveAppointmentStatus("cancelada")).toBe(false);
    expect(isActiveAppointmentStatus("no_asistio")).toBe(false);
    expect(isActiveAppointmentStatus("bloqueado")).toBe(false);
  });

  it("getStatusMeta entrega etiquetas legibles en español", () => {
    expect(getStatusMeta("no_asistio").label).toBe("No asistió");
    expect(getStatusMeta("bloqueado").label).toBe("Bloqueado");
  });

  it("vetBlockToCalendarEvent convierte bloqueos de día completo y parciales", () => {
    const fullDayBlock: VetBlock = {
      id: "blk-1",
      vetUserId: "v1",
      date: "2026-12-05",
      startTime: null,
      endTime: null,
      reason: "vacation",
      notes: null,
      createdBy: null,
      createdAt: "2026-12-01T00:00:00Z",
    };

    const fullEvent = vetBlockToCalendarEvent(fullDayBlock, "Dr. Silva");
    expect(fullEvent.id).toBe("block-blk-1");
    expect(fullEvent.isAllDay).toBe(true);
    expect(fullEvent.status).toBe("bloqueado");
    expect(fullEvent.title).toBe("Bloqueo · Vacaciones");
    expect(formatLocalYmd(fullEvent.start)).toBe("2026-12-05");

    const partialEvent = vetBlockToCalendarEvent(
      { ...fullDayBlock, id: "blk-2", startTime: "10:00", endTime: "12:30", reason: "other", notes: "Congreso" },
      "Dr. Silva",
    );
    expect(partialEvent.isAllDay).toBe(false);
    expect(partialEvent.start.getHours()).toBe(10);
    expect(partialEvent.end.getHours()).toBe(12);
    expect(partialEvent.end.getMinutes()).toBe(30);
    expect(partialEvent.blockNotes).toBe("Congreso");
  });

  it("layoutOverlappingEvents posiciona citas sin solape en 1 columna y solapadas en columnas paralelas", () => {
    const isolated = makeEvent("a", 8, 0, 8, 30);
    const overlap1 = makeEvent("b", 9, 0, 10, 0);
    const overlap2 = makeEvent("c", 9, 30, 10, 30);
    const overlap3 = makeEvent("d", 9, 45, 10, 15);

    const laidOut = layoutOverlappingEvents([overlap2, isolated, overlap3, overlap1]);
    const byId = Object.fromEntries(laidOut.map((item) => [item.event.id, item]));

    expect(byId.a.totalColumns).toBe(1);
    expect(byId.a.column).toBe(0);

    expect(byId.b.totalColumns).toBe(3);
    expect(byId.c.totalColumns).toBe(3);
    expect(byId.d.totalColumns).toBe(3);
    expect(new Set([byId.b.column, byId.c.column, byId.d.column]).size).toBe(3);
  });
});
