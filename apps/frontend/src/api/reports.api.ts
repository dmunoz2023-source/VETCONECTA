import { api } from './http/client';
import type {
  AppointmentsSummary,
  NamedOption,
  RatingItem,
  RatingSummary,
  ReportCatalog,
  ReportFilters,
  SummaryGroup,
} from '../types/report.types';
import { clinicDayEnd, clinicDayStart } from '../utils/reportDates';

/** [L2] Cuántos comentarios muestra el panel. */
export const COMMENTS_SHOWN = 5;
const RATINGS_PAGE_SIZE = 50;
/** Tope de páginas que se revisan buscando calificaciones con comentario. */
const MAX_COMMENT_PAGES = 4;

/**
 * Los endpoints de calificaciones (K2) leen una fecha sin hora como UTC. Para que usen los
 * mismos días que las citas, se envían los límites del día en hora de la clínica.
 */
function ratingParams({ from, to, vetUserId }: ReportFilters) {
  return {
    vetUserId: vetUserId || undefined,
    from: from ? clinicDayStart(from).toISOString() : undefined,
    to: to ? clinicDayEnd(to).toISOString() : undefined,
  };
}

const pendingSummaries = new Map<string, Promise<RatingSummary>>();

/**
 * GET /v1/scheduling/ratings/summary: promedio y distribución (solo admin).
 * Al filtrar por veterinario, el resumen general y el promedio por veterinario piden lo
 * mismo a la vez: comparten la petición en curso.
 */
export function fetchRatingSummary(filters: ReportFilters): Promise<RatingSummary> {
  const params = ratingParams(filters);
  const key = JSON.stringify(params);
  const pending = pendingSummaries.get(key);
  if (pending) return pending;

  const request = api
    .get<RatingSummary>('/v1/scheduling/ratings/summary', { params })
    .then(({ data }) => data)
    .finally(() => pendingSummaries.delete(key));
  pendingSummaries.set(key, request);
  return request;
}

/** GET /v1/scheduling/ratings: las últimas calificaciones que traen comentario. */
export async function fetchLatestComments(filters: ReportFilters): Promise<RatingItem[]> {
  const comments: RatingItem[] = [];

  for (let page = 1; page <= MAX_COMMENT_PAGES; page += 1) {
    const { data } = await api.get<{ data: RatingItem[]; meta: { totalPages: number } }>(
      '/v1/scheduling/ratings',
      { params: { ...ratingParams(filters), page, limit: RATINGS_PAGE_SIZE } },
    );
    comments.push(...data.data.filter((rating) => rating.comment?.trim()));
    if (comments.length >= COMMENTS_SHOWN || page >= data.meta.totalPages) break;
  }

  return comments.slice(0, COMMENTS_SHOWN);
}

/** GET /v1/scheduling/appointments/summary: citas por estado, período y especialidad. */
export async function fetchAppointmentsSummary(
  { from, to, vetUserId }: ReportFilters,
  groupBy: SummaryGroup,
): Promise<AppointmentsSummary> {
  const { data } = await api.get<AppointmentsSummary>('/v1/scheduling/appointments/summary', {
    params: {
      from: from || undefined,
      to: to || undefined,
      vetUserId: vetUserId || undefined,
      groupBy,
    },
  });
  return data;
}

/** Nombres del catálogo (veterinarios y especialidades activos). */
export async function fetchReportCatalog(): Promise<ReportCatalog> {
  const [vets, specialties] = await Promise.all([
    api.get<{ userId: string; firstName: string; lastName: string }[]>('/v1/catalog/vets'),
    api.get<NamedOption[]>('/v1/catalog/specialties'),
  ]);

  return {
    vets: vets.data.map((vet) => ({ id: vet.userId, name: `${vet.firstName} ${vet.lastName}` })),
    specialties: specialties.data.map(({ id, name }) => ({ id, name })),
  };
}
