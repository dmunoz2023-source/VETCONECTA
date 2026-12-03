/** [L2] Filtros del panel de reportes. Una cadena vacía significa sin filtro. */
export interface ReportFilters {
  /** Día 'AAAA-MM-DD' en hora de la clínica (inclusive). */
  from: string;
  /** Día 'AAAA-MM-DD' en hora de la clínica (inclusive). */
  to: string;
  vetUserId: string;
}

export type SummaryGroup = "day" | "week" | "month";

/** Citas por estado. `booked` agrupa las reservadas y las confirmadas. */
export interface StatusCounts {
  total: number;
  booked: number;
  completed: number;
  cancelled: number;
  noShow: number;
}

export type PeriodCounts = StatusCounts & {
  /** Primer día del período, 'AAAA-MM-DD'. */
  period: string;
};

export type SpecialtyCounts = StatusCounts & { specialtyId: string };

/** Respuesta de GET /v1/scheduling/appointments/summary. */
export interface AppointmentsSummary {
  groupBy: SummaryGroup;
  totals: StatusCounts;
  byPeriod: PeriodCounts[];
  bySpecialty: SpecialtyCounts[];
}

/** Respuesta de GET /v1/scheduling/ratings/summary (K2). */
export interface RatingSummary {
  /** `null` si no hay calificaciones. */
  average: number | null;
  total: number;
  distribution: Record<"1" | "2" | "3" | "4" | "5", number>;
}

/** Elemento de GET /v1/scheduling/ratings (K2). */
export interface RatingItem {
  id: string;
  appointmentId: string;
  stars: number;
  comment: string | null;
  createdAt: string;
  vetUserId: string;
  appointmentStartTime: string;
}

/** Veterinario o especialidad del catálogo, solo con lo que usa el reporte. */
export interface NamedOption {
  id: string;
  name: string;
}

export interface ReportCatalog {
  vets: NamedOption[];
  specialties: NamedOption[];
}

export interface VetRating {
  vetUserId: string;
  name: string;
  average: number | null;
  total: number;
}
