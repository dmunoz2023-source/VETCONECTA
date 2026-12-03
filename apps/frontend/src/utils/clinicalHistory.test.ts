import { describe, expect, it } from "vitest";
import type { ClinicalHistoryEvent, ClinicalTreatment } from "../types/clinical.types";
import {
  extractWeightEvolution,
  formatAppointmentStatus,
  formatTreatmentSchedule,
  groupTreatmentsByEvent,
  validateHistoryDateRange,
} from "./clinicalHistory";

const makeTreatment = (overrides: Partial<ClinicalTreatment> = {}): ClinicalTreatment => ({
  id: "t-1",
  clinicalEventId: "evt-1",
  petId: "pet-1",
  medication: "Amoxicilina",
  dose: "250 mg",
  route: "Oral",
  frequencyHours: 12,
  durationDays: 7,
  startDate: "2026-10-01T10:00:00.000Z",
  instructions: "Con alimento",
  active: true,
  ...overrides,
});

const makeEvent = (overrides: Partial<ClinicalHistoryEvent> = {}): ClinicalHistoryEvent => ({
  id: "evt-1",
  type: "consultation",
  date: "2026-10-01T10:00:00.000Z",
  weightKg: 10,
  temperatureC: 38.5,
  reason: "Control",
  diagnosis: "Sano",
  notes: "Sin observaciones",
  nextCheckup: null,
  vaccination: null,
  vet: { id: "vet-1", name: "Ana Pérez" },
  ...overrides,
});

describe("clinicalHistory utilities (L3)", () => {
  describe("groupTreatmentsByEvent", () => {
    it("groups treatments by clinicalEventId and separates standalone ones", () => {
      const t1 = makeTreatment({ id: "t-1", clinicalEventId: "evt-1" });
      const t2 = makeTreatment({ id: "t-2", clinicalEventId: "evt-1", medication: "Meloxicam" });
      const t3 = makeTreatment({ id: "t-3", clinicalEventId: "evt-2" });
      const orphan = makeTreatment({ id: "t-4", clinicalEventId: null });

      const grouped = groupTreatmentsByEvent([t1, t2, t3, orphan]);

      expect(grouped.byEvent["evt-1"]).toEqual([t1, t2]);
      expect(grouped.byEvent["evt-2"]).toEqual([t3]);
      expect(grouped.orphan).toEqual([orphan]);
    });
  });

  describe("extractWeightEvolution", () => {
    it("sorts valid weights chronologically and computes summary stats", () => {
      const summary = extractWeightEvolution([
        makeEvent({ id: "evt-3", date: "2026-11-10T10:00:00.000Z", weightKg: 12.4 }),
        makeEvent({ id: "evt-1", date: "2026-09-01T10:00:00.000Z", weightKg: 11.1 }),
        makeEvent({ id: "evt-2", date: "2026-10-05T10:00:00.000Z", weightKg: 11.8 }),
      ]);

      expect(summary.points.map((p) => p.eventId)).toEqual(["evt-1", "evt-2", "evt-3"]);
      expect(summary.latestKg).toBe(12.4);
      expect(summary.deltaKg).toBe(1.3);
      expect(summary.minKg).toBe(11.1);
      expect(summary.maxKg).toBe(12.4);
    });

    it("ignores null, zero, negative, or invalid weights and dates", () => {
      const summary = extractWeightEvolution([
        makeEvent({ id: "evt-null", weightKg: null }),
        makeEvent({ id: "evt-zero", weightKg: 0 }),
        makeEvent({ id: "evt-bad-date", date: "invalid-date", weightKg: 9 }),
        {
          id: "evt-str",
          type: "vaccine",
          date: "2026-10-15T12:00:00.000Z",
          weightKg: "9.50",
        },
      ]);

      expect(summary.points).toEqual([
        { eventId: "evt-str", date: "2026-10-15T12:00:00.000Z", weightKg: 9.5, type: "vaccine" },
      ]);
      expect(summary.latestKg).toBe(9.5);
      expect(summary.deltaKg).toBeNull();
    });

    it("returns null metrics when there are no valid weight records", () => {
      expect(extractWeightEvolution([])).toEqual({
        points: [],
        latestKg: null,
        deltaKg: null,
        minKg: null,
        maxKg: null,
      });
    });
  });

  describe("formatTreatmentSchedule", () => {
    it("formats available dosing parts and handles singular day", () => {
      expect(formatTreatmentSchedule(makeTreatment())).toBe("250 mg · Oral · cada 12 h · 7 días");
      expect(
        formatTreatmentSchedule(
          makeTreatment({ dose: "1 comp", route: null, frequencyHours: 24, durationDays: 1 }),
        ),
      ).toBe("1 comp · cada 24 h · 1 día");
    });
  });

  describe("formatAppointmentStatus", () => {
    it("translates known statuses and falls back to raw string", () => {
      expect(formatAppointmentStatus("completed")).toBe("Completada");
      expect(formatAppointmentStatus("no_show")).toBe("No asistió");
      expect(formatAppointmentStatus("custom")).toBe("custom");
    });
  });

  describe("validateHistoryDateRange", () => {
    it("returns an error when from is after to, and null otherwise", () => {
      expect(validateHistoryDateRange("2026-12-01", "2026-11-01")).toBe(
        "La fecha inicial no puede ser posterior a la fecha final.",
      );
      expect(validateHistoryDateRange("2026-11-01", "2026-11-01")).toBeNull();
      expect(validateHistoryDateRange("2026-11-01", "")).toBeNull();
    });
  });
});
