import Button from "../../../components/common/Button";
import FormField from "../../../components/common/FormField";
import SelectField from "../../../components/common/SelectField";
import type { NamedOption, ReportFilters } from "../../../types/report.types";

interface ReportFiltersBarProps {
  filters: ReportFilters;
  vets: NamedOption[];
  /** Mensaje si el rango de fechas no es válido. */
  rangeError?: string;
  onChange: (filters: ReportFilters) => void;
  onClear: () => void;
}

/** [L2] Una sola fila de filtros: se aplica a todo el reporte. */
export default function ReportFiltersBar({ filters, vets, rangeError, onChange, onClear }: ReportFiltersBarProps) {
  const isFiltered = Boolean(filters.from || filters.to || filters.vetUserId);

  return (
    <div className="vc-report-filters" role="group" aria-label="Filtros del reporte">
      <FormField
        label="Desde"
        type="date"
        value={filters.from}
        onChange={(event) => onChange({ ...filters, from: event.target.value })}
      />
      <FormField
        label="Hasta"
        type="date"
        value={filters.to}
        error={rangeError}
        onChange={(event) => onChange({ ...filters, to: event.target.value })}
      />
      <SelectField
        label="Veterinario"
        placeholder="Todos"
        value={filters.vetUserId}
        options={vets.map((vet) => ({ value: vet.id, label: vet.name }))}
        onChange={(event) => onChange({ ...filters, vetUserId: event.target.value })}
      />
      <Button type="button" onClick={onClear} disabled={!isFiltered}>
        Limpiar filtros
      </Button>
    </div>
  );
}
