import React from "react";
import { RotateCcw } from "lucide-react";
import Button from "../../../components/common/Button";
import SearchInput from "../../../components/common/SearchInput";
import type { FilterOption } from "../../../hooks/scheduling/useScheduling";
import { APPOINTMENT_STATUS_META } from "../../../utils/scheduling";
import styles from "./AgendFilters.module.css";

interface AgendFiltersProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedVet: string;
  onVetChange: (vet: string) => void;
  selectedSpecialty: string;
  onSpecialtyChange: (spec: string) => void;
  selectedStatus: string;
  onStatusChange: (status: string) => void;
  vets: FilterOption[];
  specialties: FilterOption[];
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  showBlockedLegend?: boolean;
}

const LEGEND_STATUSES = [
  "reservada",
  "confirmada",
  "realizada",
  "cancelada",
  "no_asistio",
] as const;

export const AgendFilters: React.FC<AgendFiltersProps> = ({
  searchQuery,
  onSearchChange,
  selectedVet,
  onVetChange,
  selectedSpecialty,
  onSpecialtyChange,
  selectedStatus,
  onStatusChange,
  vets,
  specialties,
  hasActiveFilters,
  onResetFilters,
  showBlockedLegend = true,
}) => {
  const legendKeys = showBlockedLegend
    ? ([...LEGEND_STATUSES, "bloqueado"] as const)
    : LEGEND_STATUSES;

  return (
    <section className={`vc-card ${styles.card}`} aria-label="Filtros de agenda">
      <div className={styles.controlsRow}>
        <div className={styles.searchBox}>
          <SearchInput
            value={searchQuery}
            onChange={onSearchChange}
            placeholder="Buscar paciente, tutor o profesional..."
            aria-label="Buscar citas"
          />
        </div>

        <div className={styles.filterGroup}>
          <select
            aria-label="Filtrar por veterinario"
            value={selectedVet}
            onChange={(e) => onVetChange(e.target.value)}
            className={styles.selectInput}
          >
            <option value="all">Todos los Veterinarios</option>
            {vets.map((vet) => (
              <option key={vet.id} value={vet.id}>
                {vet.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por especialidad"
            value={selectedSpecialty}
            onChange={(e) => onSpecialtyChange(e.target.value)}
            className={styles.selectInput}
          >
            <option value="all">Todas las Especialidades</option>
            {specialties.map((specialty) => (
              <option key={specialty.id} value={specialty.id}>
                {specialty.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por estado"
            value={selectedStatus}
            onChange={(e) => onStatusChange(e.target.value)}
            className={styles.selectInput}
          >
            <option value="all">Todos los Estados</option>
            <option value="reservada">Reservadas</option>
            <option value="confirmada">Confirmadas</option>
            <option value="realizada">Realizadas</option>
            <option value="cancelada">Canceladas</option>
            <option value="no_asistio">No Asistió</option>
            <option value="bloqueado">Bloqueadas</option>
          </select>

          {hasActiveFilters && (
            <Button type="button" className={styles.resetBtn} onClick={onResetFilters}>
              <RotateCcw size={14} aria-hidden="true" /> Limpiar filtros
            </Button>
          )}
        </div>
      </div>

      <div className={styles.legend} aria-label="Leyenda de estados">
        {legendKeys.map((key) => {
          const meta = APPOINTMENT_STATUS_META[key];
          return (
            <span key={key} className={styles.legendItem}>
              <span className={styles.legendDot} style={{ backgroundColor: meta.border }} />
              {meta.label}
            </span>
          );
        })}
      </div>
    </section>
  );
};
