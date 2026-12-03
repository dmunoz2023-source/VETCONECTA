import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ClinicalEvent, ClinicalHistoryEvent, ClinicalTreatment } from "../../types/clinical.types";
import ClinicalTimeline from "./ClinicalTimeline";

const makeHistoryEvent = (overrides: Partial<ClinicalHistoryEvent> = {}): ClinicalHistoryEvent => ({
  id: "evt-1",
  type: "consultation",
  date: "2026-11-10T14:00:00.000Z",
  weightKg: 12.5,
  temperatureC: 38.6,
  reason: "Decaimiento",
  diagnosis: "Gastritis leve",
  notes: "Dieta blanda por 5 días.",
  nextCheckup: "2026-11-20",
  vaccination: null,
  vet: { id: "vet-1", name: "Dra. Ana Pérez" },
  ...overrides,
});

const makeTreatment = (overrides: Partial<ClinicalTreatment> = {}): ClinicalTreatment => ({
  id: "tr-1",
  clinicalEventId: "evt-1",
  petId: "pet-1",
  medication: "Omeprazol",
  dose: "10 mg",
  route: "Oral",
  frequencyHours: 24,
  durationDays: 5,
  startDate: "2026-11-10T14:00:00.000Z",
  instructions: "Administrar en ayunas",
  active: true,
  ...overrides,
});

describe("ClinicalTimeline (L3)", () => {
  it("renders F3 event detail: veterinarian, weight, temperature, reason, diagnosis, observations, and next checkup", () => {
    render(<ClinicalTimeline events={[makeHistoryEvent()]} />);

    expect(screen.getByText("Consulta")).toBeInTheDocument();
    expect(screen.getByText("Dra. Ana Pérez")).toBeInTheDocument();
    expect(screen.getByText("12,5 kg")).toBeInTheDocument();
    expect(screen.getByText("38,6 °C")).toBeInTheDocument();
    expect(screen.getByText("Decaimiento")).toBeInTheDocument();
    expect(screen.getByText("Gastritis leve")).toBeInTheDocument();
    expect(screen.getByText("Dieta blanda por 5 días.")).toBeInTheDocument();
    expect(screen.getByText("Próximo control")).toBeInTheDocument();
  });

  it("shows fallback veterinarian label when F3 vet.name is null", () => {
    render(
      <ClinicalTimeline
        events={[makeHistoryEvent({ vet: { id: "vet-2", name: null }, temperatureC: null })]}
      />,
    );

    expect(screen.getByText("Veterinario sin nombre")).toBeInTheDocument();
    expect(screen.queryByText(/°C/)).not.toBeInTheDocument();
  });

  it("renders F3 vaccination details including laboratory, batch, and booster date", () => {
    render(
      <ClinicalTimeline
        events={[
          makeHistoryEvent({
            id: "evt-vax",
            type: "vaccine",
            diagnosis: null,
            nextCheckup: null,
            vaccination: {
              vaccine: "Antirrábica",
              laboratory: "LabVet",
              batch: "L-2026-09",
              boosterDate: "2027-11-10",
            },
          }),
        ]}
      />,
    );

    expect(screen.getByRole("heading", { name: "Vacuna" })).toBeInTheDocument();
    expect(screen.getByText("Antirrábica")).toBeInTheDocument();
    expect(screen.getByText("LabVet")).toBeInTheDocument();
    expect(screen.getByText("L-2026-09")).toBeInTheDocument();
    expect(screen.getByText("Próxima dosis")).toBeInTheDocument();
  });

  it("renders linked K1 treatments with active/finished status, schedule, and instructions", () => {
    render(
      <ClinicalTimeline
        events={[makeHistoryEvent()]}
        treatmentsByEvent={{
          "evt-1": [
            makeTreatment({ id: "tr-1", active: true }),
            makeTreatment({
              id: "tr-2",
              medication: "Metronidazol",
              dose: "250 mg",
              frequencyHours: 12,
              durationDays: 7,
              instructions: "Dar con comida",
              active: false,
            }),
          ],
        }}
      />,
    );

    const section = screen.getByRole("region", { name: "Tratamientos indicados" });
    expect(within(section).getByText("Omeprazol")).toBeInTheDocument();
    expect(within(section).getByText("Vigente")).toBeInTheDocument();
    expect(within(section).getByText("10 mg · Oral · cada 24 h · 5 días")).toBeInTheDocument();
    expect(within(section).getByText("Administrar en ayunas")).toBeInTheDocument();

    expect(within(section).getByText("Metronidazol")).toBeInTheDocument();
    expect(within(section).getByText("Finalizado")).toBeInTheDocument();
    expect(within(section).getByText("250 mg · Oral · cada 12 h · 7 días")).toBeInTheDocument();
    expect(within(section).getByText("Dar con comida")).toBeInTheDocument();
  });

  it("omits treatments section when an event has no linked treatments and supports legacy ClinicalEvent", () => {
    const legacyEvent: ClinicalEvent = {
      id: "evt-legacy",
      petId: "pet-1",
      veterinarianId: "vet-1",
      type: "vaccine",
      date: "2026-10-01T12:00:00.000Z",
      weightKg: "8.50",
      temperatureC: null,
      reason: null,
      diagnosis: null,
      notes: "Sin reacciones.",
      nextCheckup: null,
      vaccinationDetails: {
        vaccine: "Sextuple",
        batch: "B-11",
        laboratory: null,
        boosterDate: "2027-10-01",
      },
    };

    render(<ClinicalTimeline events={[legacyEvent]} />);

    expect(screen.queryByRole("region", { name: "Tratamientos indicados" })).not.toBeInTheDocument();
    expect(screen.getByText("Sextuple")).toBeInTheDocument();
    expect(screen.getByText("B-11")).toBeInTheDocument();
    expect(screen.getByText("8,5 kg")).toBeInTheDocument();
  });
});
