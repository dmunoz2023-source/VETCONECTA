import React from "react";
import type { Specialty, Vet } from "../../../types/agenda.types";
import { formatVetName } from "../../../utils/agenda";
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
  /** [FIX-N4] Veterinarios y especialidades del catálogo (DEF-M1-002, punto 2). */
  vets: Vet[];
  specialties: Specialty[];
}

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
}) => {
  return (
    <div className={styles.container}>
      <div className={styles.searchBox}>
        <input
          type="search"
          aria-label="Buscar en la agenda"
          value={searchQuery}
          placeholder="Buscar paciente, tutor o profesional..."
          onChange={(e) => onSearchChange(e.target.value)}
          className={styles.searchInput}
        />
      </div>
      <div className={styles.filterGroup}>
        <select
          value={selectedVet}
          aria-label="Veterinario"
          onChange={(e) => onVetChange(e.target.value)}
          className={styles.selectInput}
        >
          <option value="all">Todos los Veterinarios</option>
          {vets.map((vet) => (
            <option key={vet.userId} value={vet.userId}>
              {formatVetName(vet)}
            </option>
          ))}
        </select>

        <select
          value={selectedSpecialty}
          aria-label="Especialidad"
          onChange={(e) => onSpecialtyChange(e.target.value)}
          className={styles.selectInput}
        >
          <option value="all">Todas las Especialidades</option>
          {specialties.map((specialty) => (
            <option key={specialty.id} value={specialty.id}>
              {specialty.name}
            </option>
          ))}
        </select>

        <select
          value={selectedStatus}
          aria-label="Estado"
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
      </div>
    </div>
  );
};