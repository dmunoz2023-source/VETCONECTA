import type { ReactNode } from "react";
import Button from "../../../components/common/Button";
import StatusText from "../../../components/feedback/StatusText";

interface ReportBlockProps<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  children: (data: T) => ReactNode;
}

/**
 * Estados de carga de un bloque del reporte. Al cambiar un filtro mantiene las cifras
 * anteriores atenuadas hasta que llegan las nuevas.
 */
export default function ReportBlock<T>({ data, loading, error, onRetry, children }: ReportBlockProps<T>) {
  if (error && !loading) {
    return (
      <div className="vc-report-error" role="alert">
        <span>{error}</span>
        <Button type="button" onClick={onRetry}>
          Reintentar
        </Button>
      </div>
    );
  }
  if (data === null) return <StatusText>Cargando...</StatusText>;

  return (
    <div className={loading ? "vc-report-stale" : undefined} aria-busy={loading}>
      {children(data)}
    </div>
  );
}
