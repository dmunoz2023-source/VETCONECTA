import DataTable, { type TableColumn } from "../../../components/tables/DataTable";

interface ChartTableProps<T> {
  /** Nombre del gráfico, para el texto del botón que abre la tabla. */
  name: string;
  columns: TableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
}

/** Tabla con los mismos datos de un gráfico, para leer las cifras exactas. */
export default function ChartTable<T>({ name, columns, rows, getRowKey }: ChartTableProps<T>) {
  return (
    <details className="vc-report-details">
      <summary>Ver tabla: {name}</summary>
      <DataTable columns={columns} rows={rows} getRowKey={getRowKey} />
    </details>
  );
}
