import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { WeightEvolutionSummary } from "../../utils/clinicalHistory";
import WeightEvolutionChart from "./WeightEvolutionChart";

describe("WeightEvolutionChart (L3)", () => {
  it("renders empty message and omits chart SVG when there are no weight points", () => {
    render(
      <WeightEvolutionChart
        summary={{ points: [], latestKg: null, deltaKg: null, minKg: null, maxKg: null }}
      />,
    );

    expect(
      screen.getByText("Aún no hay registros de peso para graficar la evolución."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Gráfico de evolución del peso" })).not.toBeInTheDocument();
  });

  it("renders latest weight, 1 point, and trend hint when there is a single measurement", () => {
    const summary: WeightEvolutionSummary = {
      points: [
        {
          eventId: "evt-1",
          date: "2026-10-01T12:00:00.000Z",
          weightKg: 8.5,
          type: "consultation",
        },
      ],
      latestKg: 8.5,
      deltaKg: null,
      minKg: 8.5,
      maxKg: 8.5,
    };

    const { container } = render(<WeightEvolutionChart summary={summary} />);

    expect(screen.getByText("Último peso")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(
      screen.getByText("Se necesita al menos un segundo registro de peso para trazar la tendencia."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Variación")).not.toBeInTheDocument();
    expect(container.querySelectorAll("circle")).toHaveLength(1);
    expect(container.querySelector("polyline")).not.toBeInTheDocument();
  });

  it("renders polyline, markers with tooltips, stats, and positive/negative delta for multiple points", () => {
    const risingSummary: WeightEvolutionSummary = {
      points: [
        { eventId: "evt-1", date: "2026-09-01T12:00:00.000Z", weightKg: 10, type: "vaccine" },
        { eventId: "evt-2", date: "2026-10-01T12:00:00.000Z", weightKg: 10.6, type: "checkup" },
        { eventId: "evt-3", date: "2026-11-01T12:00:00.000Z", weightKg: 11.3, type: "consultation" },
      ],
      latestKg: 11.3,
      deltaKg: 1.3,
      minKg: 10,
      maxKg: 11.3,
    };

    const { container, rerender } = render(<WeightEvolutionChart summary={risingSummary} />);

    expect(screen.getByRole("img", { name: "Gráfico de evolución del peso" })).toBeInTheDocument();
    expect(screen.getByText("+1,3 kg")).toHaveAttribute("data-trend", "up");
    expect(screen.getByText("10 kg – 11,3 kg")).toBeInTheDocument();
    expect(container.querySelector("polyline")).toBeInTheDocument();
    expect(container.querySelectorAll("circle")).toHaveLength(3);
    expect(container.querySelectorAll("circle title")).toHaveLength(3);

    rerender(
      <WeightEvolutionChart
        summary={{
          points: [
            { eventId: "evt-1", date: "2026-09-01T12:00:00.000Z", weightKg: 12, type: "checkup" },
            { eventId: "evt-2", date: "2026-11-01T12:00:00.000Z", weightKg: 11.4, type: "consultation" },
          ],
          latestKg: 11.4,
          deltaKg: -0.6,
          minKg: 11.4,
          maxKg: 12,
        }}
      />,
    );

    expect(screen.getByText("-0,6 kg")).toHaveAttribute("data-trend", "down");
  });
});
