import type { StatusCounts } from "../../../types/report.types";

/**
 * [L2] Colores de los gráficos. Los de estado son una paleta categórica en orden fijo,
 * validada para daltonismo; cada gráfico trae además su tabla.
 */
export const STATUS_SERIES: { key: Exclude<keyof StatusCounts, "total">; label: string; color: string }[] = [
  { key: "booked", label: "Reservadas", color: "#8e4edb" },
  { key: "cancelled", label: "Canceladas", color: "#eb6834" },
  { key: "completed", label: "Realizadas", color: "#1baf7a" },
  { key: "noShow", label: "No asistió", color: "#eda100" },
];

/** Color único de los gráficos de una sola serie. */
export const SINGLE_SERIES_COLOR = "#8e4edb";

export const GRID_COLOR = "#e1e0d9";
export const AXIS_TICK = { fill: "#6b6375", fontSize: 12 };
export const SURFACE_COLOR = "#ffffff";

/** El texto del detalle usa tinta normal; el color de la serie va solo en la marca. */
export const TOOLTIP_PROPS = {
  contentStyle: { borderRadius: 8, borderColor: GRID_COLOR, fontSize: 13 },
  itemStyle: { color: "#222b27", padding: 0 },
  labelStyle: { color: "#222b27", fontWeight: 600 },
  cursor: { fill: "rgba(11, 11, 11, 0.04)" },
};
