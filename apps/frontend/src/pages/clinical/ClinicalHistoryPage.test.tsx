import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getClinicalHistory, listClinicalEvents, listPetTreatments } from "../../api/clinical.api";
import type { ClinicalHistoryResponse, ClinicalTreatment } from "../../types/clinical.types";
import type { Permission } from "../../utils/permissions";
import ClinicalHistoryPage from "./ClinicalHistoryPage";

const { permissionState } = vi.hoisted(() => ({
  permissionState: { canRegisterClinicalEvent: true },
}));

vi.mock("../../api/clinical.api", () => ({
  getClinicalHistory: vi.fn(),
  listPetTreatments: vi.fn(),
  listClinicalEvents: vi.fn(),
}));

vi.mock("../../hooks/pets/usePet", () => ({
  usePet: () => ({
    pet: {
      id: "pet-1",
      clientId: "client-1",
      name: "Polo",
      species: "dog",
      breed: "Mestizo",
      sex: "M",
      birthDate: "2022-05-10",
      color: "Café",
      microchip: null,
      photoUrl: null,
      active: true,
    },
    error: null,
    loading: false,
  }),
}));

vi.mock("../../hooks/auth/usePermissions", () => ({
  usePermissions: () => (permission: Permission) =>
    permission !== "registerClinicalEvent" || permissionState.canRegisterClinicalEvent,
}));

vi.mock("../../hooks/common/useFlashNotice", () => ({
  useFlashNotice: () => ({ notice: null, dismiss: vi.fn() }),
}));

const mockedGetHistory = vi.mocked(getClinicalHistory);
const mockedListTreatments = vi.mocked(listPetTreatments);
const mockedListEvents = vi.mocked(listClinicalEvents);

const sampleHistory: ClinicalHistoryResponse = {
  data: [
    {
      id: "evt-1",
      type: "consultation",
      date: "2026-11-12T15:00:00.000Z",
      weightKg: 13.4,
      temperatureC: 38.5,
      reason: "Control general",
      diagnosis: "Sano",
      notes: "Sin hallazgos patológicos.",
      nextCheckup: "2026-12-12",
      vaccination: null,
      vet: { id: "vet-1", name: "Dra. Ana Pérez" },
    },
  ],
  meta: { total: 12, page: 1, limit: 10, totalPages: 2 },
  appointments: [
    {
      id: "appt-1",
      startTime: "2026-10-05T14:00:00.000Z",
      endTime: "2026-10-05T14:30:00.000Z",
      status: "completed",
      vetUserId: "vet-1",
      specialtyId: "spec-1",
    },
  ],
  appointmentsAvailable: true,
};

const sampleTreatments: ClinicalTreatment[] = [
  {
    id: "tr-1",
    clinicalEventId: "evt-1",
    petId: "pet-1",
    medication: "Amoxicilina",
    dose: "250 mg",
    route: "Oral",
    frequencyHours: 12,
    durationDays: 7,
    startDate: "2026-11-12T15:00:00.000Z",
    instructions: "Dar junto con alimento",
    active: true,
  },
];

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/pets/pet-1/clinical-history"]}>
      <Routes>
        <Route path="/pets/:id/clinical-history" element={<ClinicalHistoryPage />} />
      </Routes>
    </MemoryRouter>,
  );
describe("ClinicalHistoryPage (L3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissionState.canRegisterClinicalEvent = true;
    mockedGetHistory.mockResolvedValue(sampleHistory);
    mockedListTreatments.mockResolvedValue(sampleTreatments);
    mockedListEvents.mockResolvedValue([
      {
        id: "evt-0",
        petId: "pet-1",
        veterinarianId: "vet-1",
        type: "vaccine",
        date: "2026-09-01T12:00:00.000Z",
        weightKg: "12.10",
        temperatureC: null,
        reason: null,
        diagnosis: null,
        notes: "Rabia",
        nextCheckup: null,
      },
      {
        id: "evt-1",
        petId: "pet-1",
        veterinarianId: "vet-1",
        type: "consultation",
        date: "2026-11-12T15:00:00.000Z",
        weightKg: "13.40",
        temperatureC: 38.5,
        reason: "Control general",
        diagnosis: "Sano",
        notes: "Sin hallazgos patológicos.",
        nextCheckup: "2026-12-12",
      },
    ]);
  });

  it("renders weight evolution chart, full event detail with K1 treatments, and past appointments", async () => {
    renderPage();

    await waitFor(() => expect(screen.getByText("Dra. Ana Pérez")).toBeInTheDocument());

    expect(screen.getByRole("heading", { name: "Historial clínico" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Gráfico de evolución del peso" })).toBeInTheDocument();
    expect(screen.getByText("Sin hallazgos patológicos.")).toBeInTheDocument();
    expect(screen.getByText("Amoxicilina")).toBeInTheDocument();
    expect(screen.getByText("250 mg · Oral · cada 12 h · 7 días")).toBeInTheDocument();
    expect(screen.getByText("Citas pasadas")).toBeInTheDocument();
    expect(screen.getByText("Completada")).toBeInTheDocument();
  });

  it("filters by event type and date range, and resets with Limpiar filtros", async () => {
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => expect(screen.getByText("Dra. Ana Pérez")).toBeInTheDocument());

    const filterGroup = screen.getByRole("group", { name: "Filtrar por tipo de evento" });
    await user.click(within(filterGroup).getByRole("button", { name: "Vacuna" }));

    await waitFor(() =>
      expect(mockedGetHistory).toHaveBeenLastCalledWith("pet-1", {
        type: "vaccine",
        from: "",
        to: "",
        page: 1,
        limit: 10,
      }),
    );

    const fromInput = screen.getByLabelText("Desde");
    await user.type(fromInput, "2026-10-01");

    await waitFor(() =>
      expect(mockedGetHistory).toHaveBeenLastCalledWith("pet-1", {
        type: "vaccine",
        from: "2026-10-01",
        to: "",
        page: 1,
        limit: 10,
      }),
    );

    await user.click(screen.getByRole("button", { name: "Limpiar filtros" }));

    await waitFor(() =>
      expect(mockedGetHistory).toHaveBeenLastCalledWith("pet-1", {
        type: "",
        from: "",
        to: "",
        page: 1,
        limit: 10,
      }),
    );
  });

  it("paginates F3 events and triggers window.print on Imprimir / PDF", async () => {
    const user = userEvent.setup();
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => undefined);
    renderPage();

    await waitFor(() => expect(screen.getByText("Mostrados 1-10 de 12 eventos")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "2" }));

    await waitFor(() =>
      expect(mockedGetHistory).toHaveBeenLastCalledWith("pet-1", {
        type: "",
        from: "",
        to: "",
        page: 2,
        limit: 10,
      }),
    );

    await user.click(screen.getByRole("button", { name: /Imprimir \/ PDF/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);
    printSpy.mockRestore();
  });

  it("shows loading while the clinical history request is pending", () => {
    mockedGetHistory.mockReturnValue(
      new Promise<ClinicalHistoryResponse>(() => undefined),
    );

    renderPage();

    expect(screen.getByText("Cargando...")).toBeInTheDocument();
  });

  it("shows an empty state and lets a veterinarian register the first event", async () => {
    mockedGetHistory.mockResolvedValue({
      ...sampleHistory,
      data: [],
      meta: { total: 0, page: 1, limit: 10, totalPages: 0 },
      appointments: [],
    });
    mockedListEvents.mockResolvedValue([]);
    mockedListTreatments.mockResolvedValue([]);

    renderPage();

    expect(
      await screen.findByText("Esta mascota aún no tiene eventos clínicos."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /registrar el primer evento/i }),
    ).toBeInTheDocument();
  });

  it("hides the registration action from reception when history is empty", async () => {
    permissionState.canRegisterClinicalEvent = false;
    mockedGetHistory.mockResolvedValue({
      ...sampleHistory,
      data: [],
      meta: { total: 0, page: 1, limit: 10, totalPages: 0 },
      appointments: [],
    });
    mockedListEvents.mockResolvedValue([]);
    mockedListTreatments.mockResolvedValue([]);

    renderPage();

    expect(
      await screen.findByText("Esta mascota aún no tiene eventos clínicos."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /registrar/i })).not.toBeInTheDocument();
  });

  it("shows an error and retries the clinical history request", async () => {
    const user = userEvent.setup();
    mockedGetHistory
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(sampleHistory);
    renderPage();

    await user.click(
      within(await screen.findByRole("alert")).getByRole("button", {
        name: /reintentar/i,
      }),
    );

    await waitFor(() =>
      expect(screen.getByText("Dra. Ana Pérez")).toBeInTheDocument(),
    );
    expect(mockedGetHistory).toHaveBeenCalledTimes(2);
  });
});
