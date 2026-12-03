import { Bar, BarChart, LabelList, ResponsiveContainer, XAxis, YAxis } from "recharts";
import Card from "../../../components/common/Card";
import StatusText from "../../../components/feedback/StatusText";
import DataTable, { type TableColumn } from "../../../components/tables/DataTable";
import type { useRatingsOverview, useVetRatings } from "../../../hooks/reports/useReports";
import type { NamedOption, RatingItem, RatingSummary, VetRating } from "../../../types/report.types";
import { formatClinicDate } from "../../../utils/reportDates";
import { formatAverage } from "./format";
import { AXIS_TICK, SINGLE_SERIES_COLOR } from "./chartTheme";
import ChartTable from "./ChartTable";
import ReportBlock from "./ReportBlock";

type DistributionRow = { stars: string; count: number };

const distributionRows = (summary: RatingSummary): DistributionRow[] =>
  (["5", "4", "3", "2", "1"] as const).map((stars) => ({ stars: `${stars} ★`, count: summary.distribution[stars] }));

const DISTRIBUTION_COLUMNS: TableColumn<DistributionRow>[] = [
  { key: "stars", header: "Estrellas", render: (row) => row.stars },
  { key: "count", header: "Valoraciones", render: (row) => row.count },
];

const VET_COLUMNS: TableColumn<VetRating>[] = [
  { key: "name", header: "Veterinario", render: (row) => row.name },
  {
    key: "average",
    header: "Promedio",
    render: (row) => (row.average === null ? "Sin valoraciones" : `${formatAverage(row.average)} ★`),
  },
  { key: "total", header: "Valoraciones", render: (row) => row.total },
];

function Distribution({ summary }: { summary: RatingSummary }) {
  const rows = distributionRows(summary);
  return (
    <>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 36, bottom: 0, left: 0 }}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis type="category" dataKey="stars" tick={AXIS_TICK} tickLine={false} width={40} />
          <Bar dataKey="count" fill={SINGLE_SERIES_COLOR} maxBarSize={20} radius={[0, 4, 4, 0]} isAnimationActive={false}>
            <LabelList dataKey="count" position="right" fill={AXIS_TICK.fill} fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <ChartTable name="distribución de estrellas" columns={DISTRIBUTION_COLUMNS} rows={rows} getRowKey={(row) => row.stars} />
    </>
  );
}

function Comments({ comments, vetName }: { comments: RatingItem[]; vetName: (id: string) => string }) {
  if (comments.length === 0) return <StatusText>No hay comentarios con estos filtros.</StatusText>;
  return (
    <ul className="vc-report-comments">
      {comments.map((rating) => (
        <li key={rating.id}>
          <div className="vc-report-comment-head">
            <span className="vc-report-stars" aria-label={`${rating.stars} de 5 estrellas`}>
              {"★".repeat(rating.stars)}
              {"☆".repeat(5 - rating.stars)}
            </span>
            <span>
              {vetName(rating.vetUserId)} · {formatClinicDate(rating.createdAt)}
            </span>
          </div>
          <p>{rating.comment}</p>
        </li>
      ))}
    </ul>
  );
}

interface RatingsSectionProps {
  overview: ReturnType<typeof useRatingsOverview>;
  byVet: ReturnType<typeof useVetRatings>;
  vets: NamedOption[];
  /** Falló el catálogo: sin la lista de veterinarios no se puede calcular el promedio de cada uno. */
  catalogError: string | null;
  onRetryCatalog: () => void;
}

/** [L2] Dashboard de valoraciones: promedio general y por veterinario, distribución y comentarios. */
export default function RatingsSection({ overview, byVet, vets, catalogError, onRetryCatalog }: RatingsSectionProps) {
  const vetName = (id: string) => vets.find((vet) => vet.id === id)?.name ?? "Veterinario no disponible";

  return (
    <section aria-labelledby="vc-report-ratings">
      <h2 id="vc-report-ratings">Valoraciones</h2>
      <p className="vc-report-note">Las fechas filtran por el día en que se registró la valoración.</p>

      <ReportBlock {...overview} onRetry={overview.reload}>
        {({ summary, comments }) => (
          <div className="vc-report-grid">
            <Card title="Promedio general">
              <p className="vc-report-hero">
                {summary.average === null ? "Sin valoraciones" : `${formatAverage(summary.average)} ★`}
              </p>
              <p className="vc-report-note">
                {summary.total} {summary.total === 1 ? "valoración" : "valoraciones"}
              </p>
            </Card>
            <Card title="Distribución de estrellas">
              <Distribution summary={summary} />
            </Card>
            <Card title="Últimos comentarios" className="vc-report-wide">
              <Comments comments={comments} vetName={vetName} />
            </Card>
          </div>
        )}
      </ReportBlock>

      <Card title="Promedio por veterinario" subtitle="Veterinarios activos">
        <ReportBlock
          data={catalogError ? null : byVet.data}
          loading={!catalogError && byVet.loading}
          error={catalogError ?? byVet.error}
          onRetry={catalogError ? onRetryCatalog : byVet.reload}
        >
          {(rows) => (
            <DataTable
              columns={VET_COLUMNS}
              rows={rows}
              getRowKey={(row) => row.vetUserId}
              emptyMessage="No hay veterinarios activos."
            />
          )}
        </ReportBlock>
      </Card>
    </section>
  );
}
