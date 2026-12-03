import { useState } from "react";
import PageHeader from "../../components/common/PageHeader/PageHeader";
import {
  useAppointmentsReport,
  useRatingsOverview,
  useReportCatalog,
  useVetRatings,
} from "../../hooks/reports/useReports";
import type { ReportFilters, SummaryGroup } from "../../types/report.types";
import AppointmentsSection from "./components/AppointmentsSection";
import RatingsSection from "./components/RatingsSection";
import ReportFiltersBar from "./components/ReportFiltersBar";
// Reutiliza los estilos de tarjetas, botones y tablas del panel.
import "../dashboard/DashboardHome.css";
import "./ReportsPage.css";

const NO_FILTERS: ReportFilters = { from: "", to: "", vetUserId: "" };

const isValidRange = ({ from, to }: ReportFilters) => !from || !to || from <= to;

/** [L2] Panel de reportes y valoraciones (solo admin). */
export default function ReportsPage() {
  // `draft` es lo que muestran los controles; `filters`, el último rango válido que se consultó.
  const [draft, setDraft] = useState(NO_FILTERS);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [groupBy, setGroupBy] = useState<SummaryGroup>("month");

  const catalog = useReportCatalog();
  const overview = useRatingsOverview(filters);
  const byVet = useVetRatings(filters, catalog.data?.vets);
  const appointments = useAppointmentsReport(filters, groupBy);

  const changeFilters = (next: ReportFilters) => {
    setDraft(next);
    if (isValidRange(next)) setFilters(next);
  };

  const vets = catalog.data?.vets ?? [];

  return (
    <div className="vc-dashboard vc-reports">
      <PageHeader title="Reportes" description="Valoraciones de los dueños y métricas de las citas." />

      <ReportFiltersBar
        filters={draft}
        vets={vets}
        rangeError={isValidRange(draft) ? undefined : "No puede ser anterior a la fecha inicial."}
        onChange={changeFilters}
        onClear={() => changeFilters(NO_FILTERS)}
      />

      <RatingsSection
        overview={overview}
        byVet={byVet}
        vets={vets}
        catalogError={catalog.error}
        onRetryCatalog={catalog.reload}
      />

      <AppointmentsSection
        report={appointments}
        filters={filters}
        specialties={catalog.data?.specialties ?? []}
        groupBy={groupBy}
        onGroupByChange={setGroupBy}
      />
    </div>
  );
}
