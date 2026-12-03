import type {
  ClinicalEvent,
  ClinicalEventType,
  ClinicalHistoryEvent,
  ClinicalTreatment,
} from "../types/clinical.types";

/** Single chronological point in a pet's weight evolution chart. */
export interface WeightPoint {
  eventId: string;
  date: string;
  weightKg: number;
  type: ClinicalEventType;
}

/** Aggregated weight evolution stats for a pet. */
export interface WeightEvolutionSummary {
  points: WeightPoint[];
  latestKg: number | null;
  deltaKg: number | null;
  minKg: number | null;
  maxKg: number | null;
}

/** Treatments grouped by `clinicalEventId`, plus standalone treatments without an event link. */
export interface GroupedTreatments {
  byEvent: Record<string, ClinicalTreatment[]>;
  orphan: ClinicalTreatment[];
}

const APPOINTMENT_STATUS_LABELS: Record<string, string> = {
  booked: "Reservada",
  confirmed: "Confirmada",
  completed: "Completada",
  cancelled: "Cancelada",
  no_show: "No asistió",
};

/** Groups K1 treatments by their parent `clinicalEventId` while preserving order. */
export function groupTreatmentsByEvent(treatments: ClinicalTreatment[]): GroupedTreatments {
  const byEvent: Record<string, ClinicalTreatment[]> = {};
  const orphan: ClinicalTreatment[] = [];

  for (const treatment of treatments) {
    if (!treatment.clinicalEventId) {
      orphan.push(treatment);
      continue;
    }
    if (!byEvent[treatment.clinicalEventId]) {
      byEvent[treatment.clinicalEventId] = [];
    }
    byEvent[treatment.clinicalEventId].push(treatment);
  }

  return { byEvent, orphan };
}

/** Builds chronologically sorted weight points (`> 0` kg) and summary metrics. */
export function extractWeightEvolution(
  events: ReadonlyArray<Pick<ClinicalHistoryEvent | ClinicalEvent, "id" | "date" | "weightKg" | "type">>,
): WeightEvolutionSummary {
  const validEntries: Array<WeightPoint & { timestamp: number }> = [];

  for (const event of events) {
    const weight = event.weightKg === null || event.weightKg === "" ? NaN : Number(event.weightKg);
    const timestamp = Date.parse(event.date);
    if (!Number.isFinite(weight) || weight <= 0 || Number.isNaN(timestamp)) {
      continue;
    }
    validEntries.push({
      eventId: event.id,
      date: event.date,
      weightKg: weight,
      type: event.type,
      timestamp,
    });
  }

  validEntries.sort((a, b) => a.timestamp - b.timestamp || a.eventId.localeCompare(b.eventId));

  const points: WeightPoint[] = validEntries.map(({ eventId, date, weightKg, type }) => ({
    eventId,
    date,
    weightKg,
    type,
  }));

  if (points.length === 0) {
    return { points, latestKg: null, deltaKg: null, minKg: null, maxKg: null };
  }

  const weights = points.map((point) => point.weightKg);
  const firstKg = points[0].weightKg;
  const latestKg = points[points.length - 1].weightKg;
  const deltaKg = points.length >= 2 ? Number((latestKg - firstKg).toFixed(2)) : null;

  return {
    points,
    latestKg,
    deltaKg,
    minKg: Math.min(...weights),
    maxKg: Math.max(...weights),
  };
}

/** Formats a treatment's dosing schedule (`dose · route · cada X h · X día(s)`). */
export function formatTreatmentSchedule(treatment: ClinicalTreatment): string {
  const parts: string[] = [];
  if (treatment.dose) parts.push(treatment.dose);
  if (treatment.route) parts.push(treatment.route);
  if (treatment.frequencyHours !== null && treatment.frequencyHours !== undefined) {
    parts.push(`cada ${treatment.frequencyHours} h`);
  }
  if (treatment.durationDays !== null && treatment.durationDays !== undefined) {
    parts.push(`${treatment.durationDays} ${treatment.durationDays === 1 ? "día" : "días"}`);
  }
  return parts.join(" · ");
}

/** Translates F3 appointment statuses into Spanish labels for the history view. */
export function formatAppointmentStatus(status: string): string {
  return APPOINTMENT_STATUS_LABELS[status] ?? status;
}

/** Validates an inclusive `from..to` YYYY-MM-DD date range. */
export function validateHistoryDateRange(from: string, to: string): string | null {
  if (from && to && from > to) {
    return "La fecha inicial no puede ser posterior a la fecha final.";
  }
  return null;
}
