import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse, delay } from "msw";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { server } from "../../mocks/server";
import type { ClinicalEvent } from "../../types/clinical.types";
import type { Role } from "../../types/auth.types";
import type { Permission } from "../../utils/permissions";
import { can } from "../../utils/permissions";
import ClinicalHistoryPage from "./ClinicalHistoryPage";

/**
 * [FIX-N4] Pruebas de la vista de historial clínico (punto 1 de N4): estados de carga,
 * vacío, error y éxito, y el filtro por tipo de evento.
 */

let mockRole: Role = "vet";

vi.mock("../../hooks/pets/usePet", () => ({
  usePet: () => ({ pet: { id: "pet-1", name: "Firulais", species: "dog" }, error: null, loading: false }),
}));

vi.mock("../../hooks/auth/usePermissions", () => ({
  usePermissions: () => (permission: Permission) => can(mockRole, permission),
}));

const CARNET_URL = "*/v1/clinical/pets/:petId/carnet";

function event(id: string, type: ClinicalEvent["type"], extra: Partial<ClinicalEvent> = {}): ClinicalEvent {
  return {
    id,
    petId: "pet-1",
    veterinarianId: "vet-1",
    type,
    date: "2026-11-20T13:00:00.000Z",
    weightKg: "8.50",
    temperatureC: null,
    reason: null,
    diagnosis: null,
    notes: null,
    nextCheckup: null,
    vaccinationDetails: null,
    ...extra,
  };
}

const events = [
  event("e1", "consultation", { diagnosis: "Gastritis leve" }),
  event("e2", "vaccine", { vaccinationDetails: { vaccine: "Antirrábica", batch: "L-1", laboratory: null, boosterDate: null } }),
  event("e3", "checkup", { notes: "Paciente estable" }),
];

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/pets/pet-1/clinical-history"]}>
      <Routes>
        <Route path="/pets/:id/clinical-history" element={<ClinicalHistoryPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

/** Cada evento de la línea de tiempo es un <article>. */
const timelineItems = () => screen.getAllByRole("article");

describe("ClinicalHistoryPage [FIX-N4]", () => {
  it("muestra «Cargando...» mientras llega el carnet", async () => {
    server.use(
      http.get(CARNET_URL, async () => {
        await delay(50);
        return HttpResponse.json(events);
      }),
    );
    renderPage();

    expect(screen.getByText("Cargando...")).toBeInTheDocument();
    expect(await screen.findByText("Gastritis leve")).toBeInTheDocument();
    expect(screen.queryByText("Cargando...")).not.toBeInTheDocument();
  });

  it("muestra la línea de tiempo con todos los eventos y su detalle", async () => {
    server.use(http.get(CARNET_URL, () => HttpResponse.json(events)));
    renderPage();

    expect(await screen.findByText("Gastritis leve")).toBeInTheDocument();
    expect(timelineItems()).toHaveLength(3);
    expect(screen.getByText("Paciente estable")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /todos 3/i })).toHaveAttribute("aria-pressed", "true");
  });

  it("filtra por tipo de evento y avisa si no hay de ese tipo", async () => {
    const user = userEvent.setup();
    server.use(http.get(CARNET_URL, () => HttpResponse.json([events[0], events[1]])));
    renderPage();
    await screen.findByText("Gastritis leve");

    await user.click(screen.getByRole("button", { name: /vacuna 1/i }));
    expect(timelineItems()).toHaveLength(1);
    expect(screen.queryByText("Gastritis leve")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /control 0/i }));
    expect(screen.getByText("No hay eventos de este tipo.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /registrar el primer evento/i })).not.toBeInTheDocument();
  });

  it("sin eventos lo dice y el veterinario puede registrar el primero", async () => {
    mockRole = "vet";
    server.use(http.get(CARNET_URL, () => HttpResponse.json([])));
    renderPage();

    expect(await screen.findByText("Esta mascota aún no tiene eventos clínicos.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /registrar el primer evento/i })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: /filtrar por tipo/i })).not.toBeInTheDocument();
  });

  it("recepción ve el historial vacío pero no puede registrar eventos (BR-6)", async () => {
    mockRole = "reception";
    server.use(http.get(CARNET_URL, () => HttpResponse.json([])));
    renderPage();

    expect(await screen.findByText("Esta mascota aún no tiene eventos clínicos.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /registrar/i })).not.toBeInTheDocument();
    mockRole = "vet";
  });

  it("si falla muestra el error y «Reintentar» vuelve a pedir el carnet", async () => {
    const user = userEvent.setup();
    let calls = 0;
    server.use(
      http.get(CARNET_URL, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ message: "Error interno" }, { status: 500 })
          : HttpResponse.json(events);
      }),
    );
    renderPage();

    const alert = await screen.findByRole("alert");
    expect(alert).toBeInTheDocument();

    await user.click(within(alert).getByRole("button", { name: /reintentar/i }));

    expect(await screen.findByText("Gastritis leve")).toBeInTheDocument();
    expect(calls).toBe(2);
  });
});
