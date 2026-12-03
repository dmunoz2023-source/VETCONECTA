import { useEffect, useId, useRef, useState } from "react";
import type { WeightEvolutionSummary } from "../../utils/clinicalHistory";
import { formatWeight } from "../../utils/clinicalLabels";
import { formatTimestampDate } from "../../utils/formatters";
import css from "./WeightEvolutionChart.module.css";

interface WeightEvolutionChartProps {
  summary: WeightEvolutionSummary;
}

const DEFAULT_WIDTH = 640;
/** Separación mínima entre dos fechas del eje, para que no se encimen. */
const X_LABEL_SPACE = 84;
const SVG_HEIGHT = 220;
const PAD_LEFT = 62;
const PAD_RIGHT = 46;
const X_INSET = 28;
const PAD_TOP = 24;
const PAD_BOTTOM = 36;
const PLOT_HEIGHT = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;
const GRID_STEPS = 4;

const formatDelta = (deltaKg: number): string => {
  if (deltaKg === 0) return "0 kg";
  const prefix = deltaKg > 0 ? "+" : "-";
  return `${prefix}${Math.abs(deltaKg).toLocaleString("es-CL")} kg`;
};

const getTrend = (deltaKg: number): "up" | "down" | "flat" => {
  if (deltaKg > 0) return "up";
  if (deltaKg < 0) return "down";
  return "flat";
};

/** Primera y última fecha, más las intermedias que quepan sin encimarse. */
const selectXLabelIndices = (xs: number[]): Set<number> => {
  const last = xs.length - 1;
  const indices = new Set<number>([last]);
  let previous = -Infinity;
  xs.forEach((x, index) => {
    if (x - previous >= X_LABEL_SPACE && xs[last] - x >= X_LABEL_SPACE) {
      indices.add(index);
      previous = x;
    }
  });
  return indices;
};

/** Chronological SVG chart showing a pet's weight evolution across clinical events (L3). */
export default function WeightEvolutionChart({ summary }: WeightEvolutionChartProps) {
  const gradientId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const { points, latestKg, deltaKg, minKg, maxKg } = summary;
  const hasPoints = points.length > 0;
  const plotWidth = width - PAD_LEFT - PAD_RIGHT;

  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [hasPoints]);

  if (points.length === 0) {
    return <p className={css.empty}>Aún no hay registros de peso para graficar la evolución.</p>;
  }

  const rawMin = minKg ?? points[0].weightKg;
  const rawMax = maxKg ?? points[0].weightKg;
  const span = rawMax - rawMin;
  const padding = span > 0 ? span * 0.2 : Math.max(rawMax * 0.15, 0.5);
  const domainMin = Math.max(0, rawMin - padding);
  const domainMax = rawMax + padding;
  const domainSpan = Math.max(domainMax - domainMin, 0.1);

  // En pantallas angostas se reduce el margen interior para aprovechar el ancho.
  const innerWidth = plotWidth - (width < 400 ? X_INSET / 2 : X_INSET * 2);
  const inset = (plotWidth - innerWidth) / 2;
  const coordinates = points.map((point, index) => {
    const x =
      points.length === 1
        ? PAD_LEFT + plotWidth / 2
        : PAD_LEFT + inset + (index / (points.length - 1)) * innerWidth;
    const ratio = (point.weightKg - domainMin) / domainSpan;
    const y = PAD_TOP + PLOT_HEIGHT - ratio * PLOT_HEIGHT;
    return { ...point, x, y };
  });

  const polylinePoints = coordinates.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const baselineY = PAD_TOP + PLOT_HEIGHT;
  const areaPoints =
    coordinates.length >= 2
      ? `${coordinates[0].x.toFixed(1)},${baselineY} ${polylinePoints} ${coordinates[
          coordinates.length - 1
        ].x.toFixed(1)},${baselineY}`
      : "";

  const yTicks = Array.from({ length: GRID_STEPS + 1 }, (_, i) => {
    const value = domainMin + (domainSpan * i) / GRID_STEPS;
    const y = baselineY - (PLOT_HEIGHT * i) / GRID_STEPS;
    return {
      value,
      y,
      label: value.toLocaleString("es-CL", { maximumFractionDigits: 1 }),
    };
  });

  const xLabelIndices = selectXLabelIndices(coordinates.map((c) => c.x));
  const showPointLabels = coordinates.length <= Math.min(8, Math.floor(plotWidth / 52));

  return (
    <div className={css.wrapper}>
      <dl className={css.stats}>
        <div className={css.stat}>
          <dt>Último peso</dt>
          <dd>{formatWeight(latestKg)}</dd>
        </div>
        {deltaKg !== null && (
          <div className={css.stat}>
            <dt>Variación</dt>
            <dd className={css.delta} data-trend={getTrend(deltaKg)}>
              {formatDelta(deltaKg)}
            </dd>
          </div>
        )}
        {points.length >= 2 && (
          <div className={css.stat}>
            <dt>Rango</dt>
            <dd>
              {formatWeight(minKg)} – {formatWeight(maxKg)}
            </dd>
          </div>
        )}
        <div className={css.stat}>
          <dt>Mediciones</dt>
          <dd>{points.length}</dd>
        </div>
      </dl>

      <div className={css.chartBox} ref={boxRef}>
        <svg
          className={css.svg}
          viewBox={`0 0 ${width} ${SVG_HEIGHT}`}
          role="img"
          aria-label="Gráfico de evolución del peso"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-secondary)" stopOpacity="0.24" />
              <stop offset="100%" stopColor="var(--accent-secondary)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {yTicks.map((tick, index) => (
            <g key={index}>
              <line
                x1={PAD_LEFT}
                y1={tick.y}
                x2={width - PAD_RIGHT}
                y2={tick.y}
                className={css.gridLine}
              />
              <text x={PAD_LEFT - 8} y={tick.y + 4} textAnchor="end" className={css.axisText}>
                {tick.label} kg
              </text>
            </g>
          ))}

          {areaPoints && <polygon points={areaPoints} fill={`url(#${gradientId})`} />}

          {coordinates.length >= 2 && (
            <polyline fill="none" points={polylinePoints} className={css.line} />
          )}

          {coordinates.map((point, index) => {
            const formattedDate = formatTimestampDate(point.date);
            const formattedWeight = formatWeight(point.weightKg);
            const showDate = xLabelIndices.has(index);

            return (
              <g key={point.eventId}>
                <circle cx={point.x} cy={point.y} r={5} className={css.dot}>
                  <title>{`${formattedDate}: ${formattedWeight}`}</title>
                </circle>
                {showPointLabels && (
                  <text x={point.x} y={point.y - 10} textAnchor="middle" className={css.pointLabel}>
                    {point.weightKg.toLocaleString("es-CL")} kg
                  </text>
                )}
                {showDate && (
                  <text
                    x={point.x}
                    y={SVG_HEIGHT - 10}
                    textAnchor="middle"
                    className={css.axisText}
                  >
                    {formattedDate}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {points.length === 1 && (
        <p className={css.hint}>
          Se necesita al menos un segundo registro de peso para trazar la tendencia.
        </p>
      )}
    </div>
  );
}
