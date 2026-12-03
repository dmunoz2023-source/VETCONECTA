import { ClipboardPlus, Printer } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import BackButton from "../../components/common/BackButton/BackButton";
import Button from "../../components/common/Button";
import Card from "../../components/common/Card";
import PageHeader from "../../components/common/PageHeader/PageHeader";
import Notice from "../../components/feedback/Notice";
import StatusText from "../../components/feedback/StatusText";
import TablePagination from "../../components/tables/TablePagination";
import { usePermissions } from "../../hooks/auth/usePermissions";
import { useClinicalHistory } from "../../hooks/clinical/useClinicalHistory";
import { useFlashNotice } from "../../hooks/common/useFlashNotice";
import { usePet } from "../../hooks/pets/usePet";
import type { ClinicalEventType } from "../../types/clinical.types";
import { toDateInputValue } from "../../utils/age";
import { formatAppointmentStatus, formatTreatmentSchedule } from "../../utils/clinicalHistory";
import { CLINICAL_TYPE_OPTIONS, formatClinicalType } from "../../utils/clinicalLabels";
import { formatDate, formatTimestampDate } from "../../utils/formatters";
import { petClinicalEventPath, petDetailPath } from "../../utils/navigation";
import { formatSpecies } from "../../utils/petLabels";
import ClinicalTimeline from "./ClinicalTimeline";
import WeightEvolutionChart from "./WeightEvolutionChart";
import css from "./ClinicalHistoryPage.module.css";

const formatPrintTime = (isoTimestamp: string): string => {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return "—";
  const day = date.toLocaleDateString("es-CL");
  const time = date.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
  return `${day} · ${time}`;
};

/**
 * Detailed clinical history of the patient (/pets/:id/clinical-history, F3 + K1 + L3):
 * weight evolution chart, timeline with type/date filters and pagination,
 * K1 treatments per event, past appointments, and print/PDF export.
 */
export default function ClinicalHistoryPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const can = usePermissions();
  const { notice, dismiss } = useFlashNotice();
  const { pet } = usePet(id);
  const {
    events,
    meta,
    appointments,
    appointmentsAvailable,
    treatmentsByEvent,
    orphanTreatments,
    treatmentsError,
    weightEvolution,
    type,
    from,
    to,
    setType,
    setFrom,
    setTo,
    setPage,
    clearFilters,
    hasActiveFilters,
    dateRangeError,
    loading,
    error,
    reload,
  } = useClinicalHistory(id);

  const typeFilters: Array<{ value: ClinicalEventType | ""; label: string }> = [
    { value: "", label: "Todos" },
    ...CLINICAL_TYPE_OPTIONS.map((option) => ({ value: option.value, label: option.label })),
  ];

  const emptyMessage = hasActiveFilters
    ? "No hay eventos clínicos para los filtros aplicados."
    : "Esta mascota aún no tiene eventos clínicos.";

  const today = toDateInputValue(new Date());
  const activeFilterSummary = [
    type ? `Tipo: ${formatClinicalType(type)}` : null,
    from ? `Desde: ${formatDate(from)}` : null,
    to ? `Hasta: ${formatDate(to)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className={css.page}>
      <div className={css.noPrint}>
        <BackButton to={petDetailPath(id)} label="Volver a la ficha" />
      </div>

      <PageHeader
        title="Historial clínico"
        description={pet ? `${pet.name} · ${formatSpecies(pet.species)}` : undefined}
        actions={
          <div className={`${css.headerActions} ${css.noPrint}`}>
            <Button type="button" onClick={() => window.print()}>
              <Printer size={16} /> Imprimir / PDF
            </Button>
            {can("registerClinicalEvent") && (
              <Button variant="primary" onClick={() => navigate(petClinicalEventPath(id))}>
                <ClipboardPlus size={16} /> Registrar evento
              </Button>
            )}
          </div>
        }
      />

      <section className={css.printHeader} aria-label="Resumen de impresión">
        <h2>VetConecta — Historial clínico</h2>
        <p>
          {pet
            ? `${pet.name} · ${formatSpecies(pet.species)}${pet.breed ? ` · ${pet.breed}` : ""}`
            : `Paciente ${id}`}
        </p>
        <p>Emitido el {formatDate(today)}</p>
        {activeFilterSummary && <p>Filtros: {activeFilterSummary}</p>}
      </section>

      {notice && (
        <div className={css.noPrint}>
          <Notice message={notice} onDismiss={dismiss} />
        </div>
      )}

      <div className={css.stack}>
        <Card
          title="Evolución del peso"
          subtitle="Seguimiento cronológico de mediciones registradas"
        >
          <WeightEvolutionChart summary={weightEvolution} />
        </Card>

        <Card title="Línea de tiempo">
          <div className={`${css.toolbar} ${css.noPrint}`}>
            <div className={css.filters} role="group" aria-label="Filtrar por tipo de evento">
              {typeFilters.map((filter) => (
                <button
                  key={filter.value || "all"}
                  type="button"
                  className={css.filter}
                  aria-pressed={type === filter.value}
                  onClick={() => setType(filter.value)}
                >
                  {filter.label}
                </button>
              ))}
            </div>

            <div className={css.dateFilters}>
              <label className={css.dateField}>
                <span>Desde</span>
                <input
                  type="date"
                  className={css.dateInput}
                  max={to || today}
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label className={css.dateField}>
                <span>Hasta</span>
                <input
                  type="date"
                  className={css.dateInput}
                  min={from || undefined}
                  max={today}
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
              {hasActiveFilters && (
                <Button type="button" onClick={clearFilters}>
                  Limpiar filtros
                </Button>
              )}
            </div>
          </div>

          {dateRangeError && (
            <p className={css.error} role="alert">
              {dateRangeError}
            </p>
          )}

          {treatmentsError && (
            <p className={css.warning} role="status">
              {treatmentsError}
            </p>
          )}

          {loading && <StatusText>Cargando...</StatusText>}
          {error && (
            <div role="alert">
              <p className={css.error}>{error}</p>
              <Button onClick={reload}>Reintentar</Button>
            </div>
          )}

          {!loading &&
            !error &&
            !dateRangeError &&
            (events.length > 0 ? (
              <>
                <ClinicalTimeline events={events} treatmentsByEvent={treatmentsByEvent} />
                {meta.totalPages > 1 && (
                  <div className={css.noPrint}>
                    <TablePagination
                      page={meta.page}
                      pageSize={meta.limit}
                      total={meta.total}
                      itemLabel="eventos"
                      onPageChange={setPage}
                    />
                  </div>
                )}
              </>
            ) : (
              <div className={css.empty}>
                <StatusText>{emptyMessage}</StatusText>
                {hasActiveFilters ? (
                  <Button type="button" onClick={clearFilters}>
                    Limpiar filtros
                  </Button>
                ) : (
                  can("registerClinicalEvent") && (
                    <Button variant="primary" onClick={() => navigate(petClinicalEventPath(id))}>
                      <ClipboardPlus size={16} /> Registrar el primer evento
                    </Button>
                  )
                )}
              </div>
            ))}
        </Card>

        {orphanTreatments.length > 0 && (
          <Card title="Otros tratamientos registrados">
            <ul className={css.orphanList}>
              {orphanTreatments.map((treatment) => {
                const schedule = formatTreatmentSchedule(treatment);
                return (
                  <li key={treatment.id} className={css.orphanItem}>
                    <div className={css.orphanHeader}>
                      <strong>{treatment.medication ?? "Tratamiento indicado"}</strong>
                      <span
                        className={css.statusPill}
                        data-active={treatment.active ? "true" : "false"}
                      >
                        {treatment.active ? "Vigente" : "Finalizado"}
                      </span>
                    </div>
                    {schedule && <p className={css.orphanSchedule}>{schedule}</p>}
                    {treatment.startDate && (
                      <p className={css.orphanMeta}>
                        Inicio: {formatTimestampDate(treatment.startDate)}
                      </p>
                    )}
                    {treatment.instructions && (
                      <p className={css.orphanInstructions}>{treatment.instructions}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        )}

        {(appointments.length > 0 || !appointmentsAvailable) && (
          <Card title="Citas pasadas">
            {!appointmentsAvailable ? (
              <StatusText>
                No se pudo consultar el historial de citas en este momento.
              </StatusText>
            ) : (
              <ul className={css.appointmentsList}>
                {appointments.map((appointment) => (
                  <li key={appointment.id} className={css.appointmentItem}>
                    <span className={css.appointmentDate}>
                      {formatPrintTime(appointment.startTime)}
                    </span>
                    <span className={css.appointmentStatus} data-status={appointment.status}>
                      {formatAppointmentStatus(appointment.status)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
