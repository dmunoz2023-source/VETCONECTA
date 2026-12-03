import type { VetBlock } from "../types/agenda.types";
import type { CalendarEvent } from "../types/scheduling.types";
import { formatBlockReason } from "./agenda";

const CLINIC_TIME_ZONE = "America/Santiago";

export interface AppointmentStatusMeta {
  label: string;
  bg: string;
  border: string;
  text: string;
  badgeBg: string;
  badgeColor: string;
}

export const APPOINTMENT_STATUS_META: Record<CalendarEvent["status"], AppointmentStatusMeta> = {
  reservada: {
    label: "Reservada",
    bg: "rgba(245, 158, 11, 0.14)",
    border: "#f59e0b",
    text: "#b45309",
    badgeBg: "#fef3c7",
    badgeColor: "#b45309",
  },
  confirmada: {
    label: "Confirmada",
    bg: "rgba(59, 130, 246, 0.14)",
    border: "#3b82f6",
    text: "#1d4ed8",
    badgeBg: "#dbeafe",
    badgeColor: "#1d4ed8",
  },
  realizada: {
    label: "Realizada",
    bg: "rgba(16, 185, 129, 0.14)",
    border: "#10b981",
    text: "#047857",
    badgeBg: "#d1fae5",
    badgeColor: "#047857",
  },
  cancelada: {
    label: "Cancelada",
    bg: "rgba(239, 68, 68, 0.12)",
    border: "#ef4444",
    text: "#b91c1c",
    badgeBg: "#fee2e2",
    badgeColor: "#b91c1c",
  },
  no_asistio: {
    label: "No asistió",
    bg: "rgba(107, 114, 128, 0.14)",
    border: "#6b7280",
    text: "#374151",
    badgeBg: "#f3f4f6",
    badgeColor: "#374151",
  },
  bloqueado: {
    label: "Bloqueado",
    bg: "rgba(142, 78, 219, 0.10)",
    border: "#8E4EDB",
    text: "#5B2A9E",
    badgeBg: "#f3e8ff",
    badgeColor: "#5B2A9E",
  },
};

export function getStatusMeta(status: CalendarEvent["status"]): AppointmentStatusMeta {
  return APPOINTMENT_STATUS_META[status] ?? APPOINTMENT_STATUS_META.confirmada;
}

/** Solo citas activas (reservada o confirmada) pueden cerrarse o cancelarse. */
export function isActiveAppointmentStatus(status: CalendarEvent["status"]): boolean {
  return status === "reservada" || status === "confirmada";
}

/** Formatea una fecha local como YYYY-MM-DD sin desplazamiento UTC. */
export function formatLocalYmd(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Construye un Date en hora local a partir de YYYY-MM-DD y HH:mm (o HH:mm:ss). */
export function parseLocalDateTime(dateYmd: string, timeHm?: string | null): Date {
  const [year, month, day] = dateYmd.split("-").map(Number);
  if (!timeHm) {
    return new Date(year, month - 1, day, 0, 0, 0, 0);
  }
  const [hours = 0, minutes = 0] = timeHm.split(":").map(Number);
  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

/** Formatea un instante ISO a HH:mm en hora de la clínica (24h). */
export function formatSlotTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-CL", {
    timeZone: CLINIC_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

/** Convierte un VetBlock de scheduling-service en un CalendarEvent visualizable en la grilla. */
export function vetBlockToCalendarEvent(block: VetBlock, vetName: string): CalendarEvent {
  const reasonLabel = formatBlockReason(block.reason);
  const isAllDay = !block.startTime || !block.endTime;
  const start = isAllDay
    ? parseLocalDateTime(block.date, "00:00")
    : parseLocalDateTime(block.date, block.startTime);
  const end = isAllDay
    ? parseLocalDateTime(block.date, "23:59")
    : parseLocalDateTime(block.date, block.endTime);

  return {
    id: `block-${block.id}`,
    title: `Bloqueo · ${reasonLabel}`,
    patientName: "",
    clientName: "",
    phone: "",
    vetId: block.vetUserId,
    vetName,
    specialtyId: "",
    specialtyName: "",
    start,
    end,
    status: "bloqueado",
    isAllDay,
    blockReason: reasonLabel,
    blockNotes: block.notes ?? null,
  };
}

export interface PositionedCalendarEvent {
  event: CalendarEvent;
  column: number;
  totalColumns: number;
}

/**
 * Agrupa eventos en clusters conectados de solapamiento y asigna columnas
 * lado a lado para evitar que las citas simultáneas se tapen entre sí.
 */
export function layoutOverlappingEvents(events: CalendarEvent[]): PositionedCalendarEvent[] {
  if (events.length === 0) return [];

  const sorted = [...events].sort((a, b) => {
    const startDiff = a.start.getTime() - b.start.getTime();
    if (startDiff !== 0) return startDiff;
    return a.end.getTime() - b.end.getTime();
  });

  const positioned: PositionedCalendarEvent[] = [];
  let cluster: CalendarEvent[] = [];
  let clusterEnd = -Infinity;

  const flushCluster = () => {
    if (cluster.length === 0) return;

    const columnEndTimes: number[] = [];
    const assignments: Array<{ event: CalendarEvent; column: number }> = [];

    for (const event of cluster) {
      const startMs = event.start.getTime();
      const endMs = Math.max(event.end.getTime(), startMs + 1);
      let colIndex = columnEndTimes.findIndex((colEnd) => colEnd <= startMs);
      if (colIndex === -1) {
        colIndex = columnEndTimes.length;
        columnEndTimes.push(endMs);
      } else {
        columnEndTimes[colIndex] = endMs;
      }
      assignments.push({ event, column: colIndex });
    }

    const totalColumns = columnEndTimes.length;
    for (const item of assignments) {
      positioned.push({
        event: item.event,
        column: item.column,
        totalColumns,
      });
    }
  };

  for (const event of sorted) {
    const startMs = event.start.getTime();
    const endMs = Math.max(event.end.getTime(), startMs + 1);

    if (cluster.length > 0 && startMs >= clusterEnd) {
      flushCluster();
      cluster = [];
      clusterEnd = -Infinity;
    }

    cluster.push(event);
    if (endMs > clusterEnd) clusterEnd = endMs;
  }

  flushCluster();
  return positioned;
}
