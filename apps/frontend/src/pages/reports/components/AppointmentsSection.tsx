import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Card from "../../../components/common/Card";
import SelectField from "../../../components/common/SelectField";
import StatusText from "../../../components/feedback/StatusText";
import type { TableColumn } from "../../../components/tables/DataTable";
import type { useAppointmentsReport } from "../../../hooks/reports/useReports";
import type {
  AppointmentsSummary,
  NamedOption,
  ReportFilters,
  StatusCounts,
  SummaryGroup,
} from "../../../types/report.types";
import { fillPeriods, periodAxisLabel, periodLabel } from "../../../utils/reportDates";
import { AXIS_TICK, GRID_COLOR, STATUS_SERIES, SURFACE_COLOR, TOOLTIP_PROPS } from "./chartTheme";
import ChartTable from "./ChartTable";
import ReportBlock from "./ReportBlock";

const GROUP_OPTIONS: { value: SummaryGroup; label: string }[] = [
  { value: "day", label: "Por día" },
  { value: "week", label: "Por semana" },
  { value: "month", label: "Por mes" },
];

type NamedCounts = StatusCounts & { key: string; name: string };

const countColumns = (header: string): TableColumn<NamedCounts>[] => [
  { key: "name", header, render: (row) => row.name },
  ...STATUS_SERIES.map(({ key, label }) => ({ key, header: label, render: (row: NamedCounts) => row[key] })),
  { key: "total", header: "Total", render: (row) => row.total },
];

/** Barras apiladas por estado; la separación entre tramos es un borde del color del fondo. */
const statusBars = (stackId: string) =>
  STATUS_SERIES.map(({ key, label, color }) => (
    <Bar
      key={key}
      dataKey={key}
      name={label}
      stackId={stackId}
      fill={color}
      stroke={SURFACE_COLOR}
      strokeWidth={1}
      maxBarSize={24}
      isAnimationActive={false}
    />
  ));

// Recharts ordena la leyenda y el detalle por nombre: aquí se mantiene el orden de las barras.
const legend = (
  <Legend
    iconType="square"
    itemSorter={null}
    formatter={(value: string) => <span className="vc-report-legend">{value}</span>}
  />
);

const tooltip = (
  <Tooltip
    {...TOOLTIP_PROPS}
    itemSorter={(item) => STATUS_SERIES.findIndex((series) => series.key === item.dataKey)}
  />
);

function PeriodChart({ summary, filters }: { summary: AppointmentsSummary; filters: ReportFilters }) {
  const periods = fillPeriods(summary.byPeriod, summary.groupBy, filters.from, filters.to);

  if (periods === null) {
    return <StatusText>El rango es demasiado largo para esta agrupación. Elige semana o mes.</StatusText>;
  }

  const rows: NamedCounts[] = periods.map((row) => ({
    ...row,
    key: row.period,
    name: periodLabel(row.period, summary.groupBy),
  }));
  const data = periods.map((row) => ({ ...row, label: periodAxisLabel(row.period, summary.groupBy) }));

  return (
    <>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID_COLOR} />
          <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} stroke={GRID_COLOR} minTickGap={8} />
          <YAxis allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} width={36} />
          {tooltip}
          {legend}
          {statusBars("period")}
        </BarChart>
      </ResponsiveContainer>
      <ChartTable name="citas por período" columns={countColumns("Período")} rows={rows} getRowKey={(row) => row.key} />
    </>
  );
}

function SpecialtyChart({ summary, specialties }: { summary: AppointmentsSummary; specialties: NamedOption[] }) {
  const rows: NamedCounts[] = summary.bySpecialty.map((row) => ({
    ...row,
    key: row.specialtyId,
    name: specialties.find((item) => item.id === row.specialtyId)?.name ?? "Especialidad no disponible",
  }));

  return (
    <>
      <ResponsiveContainer width="100%" height={rows.length * 40 + 60}>
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid horizontal={false} stroke={GRID_COLOR} />
          <XAxis type="number" allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="name" tick={AXIS_TICK} tickLine={false} stroke={GRID_COLOR} width={150} />
          {tooltip}
          {legend}
          {statusBars("specialty")}
        </BarChart>
      </ResponsiveContainer>
      <ChartTable name="citas por especialidad" columns={countColumns("Especialidad")} rows={rows} getRowKey={(row) => row.key} />
    </>
  );
}

interface AppointmentsSectionProps {
  report: ReturnType<typeof useAppointmentsReport>;
  filters: ReportFilters;
  specialties: NamedOption[];
  groupBy: SummaryGroup;
  onGroupByChange: (groupBy: SummaryGroup) => void;
}

/** [L2] Métricas operativas: citas por estado, por período y por especialidad. */
export default function AppointmentsSection({
  report,
  filters,
  specialties,
  groupBy,
  onGroupByChange,
}: AppointmentsSectionProps) {
  return (
    <section aria-labelledby="vc-report-appointments">
      <h2 id="vc-report-appointments">Citas</h2>
      <p className="vc-report-note">
        Las fechas filtran por el día de la cita. «Reservadas» incluye las confirmadas.
      </p>

      <ReportBlock {...report} onRetry={report.reload}>
        {(summary) => (
          <>
            <dl className="vc-report-kpis">
              {[{ key: "total" as const, label: "Total", color: null }, ...STATUS_SERIES].map(({ key, label, color }) => (
                <div className="vc-report-kpi" key={key}>
                  <dt>
                    {color && <span className="vc-report-dot" style={{ background: color }} aria-hidden="true" />}
                    {label}
                  </dt>
                  <dd>{summary.totals[key]}</dd>
                </div>
              ))}
            </dl>

            {summary.totals.total === 0 ? (
              <StatusText>No hay citas con estos filtros.</StatusText>
            ) : (
              <>
                <Card
                  title="Citas por período"
                  actions={
                    <SelectField
                      label="Agrupar"
                      placeholder="Elige..."
                      value={groupBy}
                      options={GROUP_OPTIONS}
                      onChange={(event) => {
                        if (event.target.value) onGroupByChange(event.target.value as SummaryGroup);
                      }}
                    />
                  }
                >
                  <PeriodChart summary={summary} filters={filters} />
                </Card>
                <Card title="Citas por especialidad">
                  <SpecialtyChart summary={summary} specialties={specialties} />
                </Card>
              </>
            )}
          </>
        )}
      </ReportBlock>
    </section>
  );
}
