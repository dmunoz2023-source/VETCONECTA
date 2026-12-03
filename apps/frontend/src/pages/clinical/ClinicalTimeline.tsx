import { CalendarClock, Pill, Scale, Stethoscope, Syringe, Thermometer } from "lucide-react";
import type { ClinicalEvent, ClinicalHistoryEvent, ClinicalTreatment } from "../../types/clinical.types";
import { CLINICAL_TYPE_ICONS } from "../../utils/clinicalIcons";
import { formatTreatmentSchedule } from "../../utils/clinicalHistory";
import { formatClinicalType, formatNextDateLabel, formatWeight } from "../../utils/clinicalLabels";
import { formatDate, formatTimestampDate } from "../../utils/formatters";
import css from "./ClinicalTimeline.module.css";

export type ClinicalTimelineEvent = ClinicalHistoryEvent | ClinicalEvent;

interface ClinicalTimelineProps {
  events: ClinicalTimelineEvent[];
  treatmentsByEvent?: Record<string, ClinicalTreatment[]>;
}

const formatTemperature = (temperatureC: string | number | null | undefined): string | null => {
  if (temperatureC === null || temperatureC === undefined || temperatureC === "") return null;
  const parsed = Number(temperatureC);
  return Number.isFinite(parsed) ? `${parsed.toLocaleString("es-CL")} °C` : null;
};

/** Read-only timeline of the clinical record (F3 + K1 + BR-6); events arrive already sorted. */
export default function ClinicalTimeline({ events, treatmentsByEvent }: ClinicalTimelineProps) {
  return (
    <ol className={css.timeline}>
      {events.map((event) => {
        const Icon = CLINICAL_TYPE_ICONS[event.type];
        const vaccine = "vaccination" in event ? event.vaccination : event.vaccinationDetails ?? null;
        const vetName = "vet" in event ? (event.vet.name ?? "Veterinario sin nombre") : null;
        const temperature = formatTemperature(event.temperatureC);
        // A vaccine keeps its next dose in the vaccination details; the others in `nextCheckup`.
        const nextDate = event.type === "vaccine" ? vaccine?.boosterDate : event.nextCheckup;
        const treatments = treatmentsByEvent?.[event.id] ?? [];

        return (
          <li key={event.id} className={css.item} data-type={event.type}>
            <span className={css.marker} aria-hidden="true">
              {Icon && <Icon size={16} />}
            </span>
            <article className={css.card}>
              <header className={css.header}>
                <h3>{formatClinicalType(event.type)}</h3>
                <time dateTime={event.date}>{formatTimestampDate(event.date)}</time>
              </header>
              <ul className={css.facts}>
                {vetName && (
                  <li>
                    <Stethoscope size={14} aria-hidden="true" />
                    <span>Veterinario</span> <strong>{vetName}</strong>
                  </li>
                )}
                <li>
                  <Scale size={14} aria-hidden="true" />
                  <span>Peso</span> <strong>{formatWeight(event.weightKg)}</strong>
                </li>
                {temperature && (
                  <li>
                    <Thermometer size={14} aria-hidden="true" />
                    <span>Temperatura</span> <strong>{temperature}</strong>
                  </li>
                )}
                {vaccine?.vaccine && (
                  <li>
                    <Syringe size={14} aria-hidden="true" />
                    <span>Vacuna</span> <strong>{vaccine.vaccine}</strong>
                  </li>
                )}
                {vaccine?.laboratory && (
                  <li>
                    <span>Laboratorio</span> <strong>{vaccine.laboratory}</strong>
                  </li>
                )}
                {vaccine?.batch && (
                  <li>
                    <span>Lote</span> <strong>{vaccine.batch}</strong>
                  </li>
                )}
                {nextDate && (
                  <li>
                    <CalendarClock size={14} aria-hidden="true" />
                    <span>{formatNextDateLabel(event.type)}</span> <strong>{formatDate(nextDate)}</strong>
                  </li>
                )}
              </ul>

              {event.reason && (
                <p className={css.metaRow}>
                  <span>Motivo</span> {event.reason}
                </p>
              )}
              {event.diagnosis && (
                <p className={css.diagnosis}>
                  <span>Diagnóstico</span> {event.diagnosis}
                </p>
              )}
              {event.notes && (
                <p className={css.notes} aria-label="Observaciones">
                  {event.notes}
                </p>
              )}

              {treatments.length > 0 && (
                <section className={css.treatments} aria-label="Tratamientos indicados">
                  <h4 className={css.treatmentsTitle}>
                    <Pill size={14} aria-hidden="true" />
                    Tratamientos indicados
                  </h4>
                  <ul className={css.treatmentList}>
                    {treatments.map((treatment) => {
                      const schedule = formatTreatmentSchedule(treatment);
                      return (
                        <li key={treatment.id} className={css.treatmentItem}>
                          <div className={css.treatmentHeader}>
                            <strong>{treatment.medication ?? "Tratamiento indicado"}</strong>
                            <span
                              className={css.treatmentBadge}
                              data-active={treatment.active ? "true" : "false"}
                            >
                              {treatment.active ? "Vigente" : "Finalizado"}
                            </span>
                          </div>
                          {schedule && <p className={css.treatmentSchedule}>{schedule}</p>}
                          {treatment.startDate && (
                            <p className={css.treatmentMeta}>
                              Inicio: {formatTimestampDate(treatment.startDate)}
                            </p>
                          )}
                          {treatment.instructions && (
                            <p className={css.treatmentInstructions}>{treatment.instructions}</p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </article>
          </li>
        );
      })}
    </ol>
  );
}
