import type { PeriodCounts, SummaryGroup } from "../types/report.types";

/** [L2] Zona horaria de la clínica: los filtros del reporte son días en esta zona. */
const CLINIC_TIME_ZONE = "America/Santiago";

/** Máximo de barras en el gráfico por período (un año por día). */
export const MAX_PERIODS = 366;

const DAY_MS = 24 * 60 * 60 * 1000;

const offsetFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: CLINIC_TIME_ZONE,
  timeZoneName: "longOffset",
});
const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: CLINIC_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const utcDate = (date: string): Date => new Date(`${date}T00:00:00Z`);
const toIsoDay = (date: Date): string => date.toISOString().slice(0, 10);

/** Desfase de la clínica en ese instante, en milisegundos (cambia con el horario de verano). */
function offsetMs(instant: number): number {
  const name = offsetFormatter.formatToParts(instant).find((part) => part.type === "timeZoneName")?.value;
  const match = /([+-])(\d{2}):(\d{2})/.exec(name ?? "");
  if (!match) return 0;
  const [, sign, hours, minutes] = match;
  return (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes)) * 60_000;
}

export function addDays(date: string, days: number): string {
  return toIsoDay(new Date(utcDate(date).getTime() + days * DAY_MS));
}

/**
 * Instante en que empieza un día de la clínica. Los días en que cambia la hora hay dos
 * desfases posibles: se usa el primer instante que ya cae en ese día.
 */
export function clinicDayStart(date: string): Date {
  const wallClock = utcDate(date).getTime();
  const candidates = [wallClock - DAY_MS, wallClock + DAY_MS]
    .map((around) => wallClock - offsetMs(around))
    .sort((a, b) => a - b);
  return new Date(candidates.find((instant) => dayFormatter.format(instant) === date) ?? candidates[0]);
}

/** Último milisegundo de un día de la clínica. */
export function clinicDayEnd(date: string): Date {
  return new Date(clinicDayStart(addDays(date, 1)).getTime() - 1);
}

/** Primer día del período que contiene la fecha (la semana empieza el lunes, igual que la API). */
export function periodStart(date: string, groupBy: SummaryGroup): string {
  if (groupBy === "month") return `${date.slice(0, 7)}-01`;
  if (groupBy === "week") return addDays(date, -((utcDate(date).getUTCDay() + 6) % 7));
  return date;
}

function nextPeriod(period: string, groupBy: SummaryGroup): string {
  if (groupBy === "day") return addDays(period, 1);
  if (groupBy === "week") return addDays(period, 7);
  const next = utcDate(period);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return toIsoDay(next);
}

/**
 * La API solo devuelve los períodos con citas: aquí se completan con ceros los que faltan,
 * para que el gráfico no junte barras de fechas separadas. Cubre el rango filtrado o, sin
 * filtro, desde la primera hasta la última cita. Devuelve `null` si son demasiados períodos.
 */
export function fillPeriods(
  rows: PeriodCounts[],
  groupBy: SummaryGroup,
  from: string,
  to: string,
): PeriodCounts[] | null {
  if (rows.length === 0) return [];

  const byPeriod = new Map(rows.map((row) => [row.period, row]));
  const first = periodStart(from || rows[0].period, groupBy);
  const last = periodStart(to || rows[rows.length - 1].period, groupBy);
  const filled: PeriodCounts[] = [];

  for (let period = first; period <= last; period = nextPeriod(period, groupBy)) {
    if (filled.length === MAX_PERIODS) return null;
    filled.push(
      byPeriod.get(period) ?? { period, total: 0, booked: 0, completed: 0, cancelled: 0, noShow: 0 },
    );
  }
  return filled;
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Etiqueta corta para el eje: "30-11", o "nov 2026" por mes. */
export function periodAxisLabel(period: string, groupBy: SummaryGroup): string {
  const [year, month, day] = period.split("-");
  if (groupBy === "month") return `${MONTHS[Number(month) - 1]} ${year}`;
  return `${day}-${month}`;
}

/** Etiqueta completa para la tabla y el detalle al pasar el cursor. */
export function periodLabel(period: string, groupBy: SummaryGroup): string {
  const [year, month, day] = period.split("-");
  if (groupBy === "month") return periodAxisLabel(period, groupBy);
  const date = `${day}-${month}-${year}`;
  return groupBy === "week" ? `Semana del ${date}` : date;
}

/** Instante ISO → "30-11-2026" en hora de la clínica. */
export function formatClinicDate(iso: string): string {
  const [year, month, day] = dayFormatter.format(new Date(iso)).split("-");
  return `${day}-${month}-${year}`;
}
