import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Pet } from "../../types/pet.types";
import type { Permission } from "../../utils/permissions";
import { can } from "../../utils/permissions";
import type { Role } from "../../types/auth.types";
import PetDetailPage from "./PetDetailPage";

const reactivate = vi.fn();
const deactivate = vi.fn();
let mockPet: Pet;
let mockRole: Role;

vi.mock("../../hooks/pets/usePet", () => ({
  usePet: () => ({ pet: mockPet, error: null, loading: false, deactivate, reactivate }),
}));

vi.mock("../../hooks/auth/usePermissions", () => ({
  usePermissions: () => (permission: Permission) => can(mockRole, permission),
}));

const basePet: Pet = {
  id: "pet-1",
  clientId: "client-1",
  name: "Firulais",
  species: "dog",
  breed: null,
  sex: null,
  birthDate: null,
  color: null,
  microchip: null,
  photoUrl: null,
  active: false,
  age: null,
  client: { id: "client-1", rut: "11.111.111-1", firstName: "Ana", lastName: "Pérez" },
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/pacientes/pet-1"]}>
      <Routes>
        <Route path="/pacientes/:id" element={<PetDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("PetDetailPage - reactivar una mascota dada de baja", () => {
  beforeEach(() => {
    reactivate.mockReset().mockResolvedValue(undefined);
    deactivate.mockReset();
    mockPet = { ...basePet };
    mockRole = "admin";
  });

  it("muestra «Reactivar» en una mascota inactiva y oculta «Desactivar»", () => {
    renderPage();

    expect(screen.getByRole("button", { name: /reactivar/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /desactivar/i })).not.toBeInTheDocument();
    expect(screen.getByText("Inactivo")).toBeInTheDocument();
  });

  it("no muestra «Reactivar» si la mascota está activa", () => {
    mockPet = { ...basePet, active: true };
    renderPage();

    expect(screen.queryByRole("button", { name: /reactivar/i })).not.toBeInTheDocument();
  });

  it("«Reactivar» sigue los roles de PATCH /v1/pets/{id}: reception, admin y vet", () => {
    for (const role of ["reception", "admin", "vet"] as const) {
      mockRole = role;
      const { unmount } = renderPage();
      expect(screen.getByRole("button", { name: /reactivar/i })).toBeInTheDocument();
      unmount();
    }
  });

  it("al confirmar llama a reactivate y muestra el aviso", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /reactivar/i }));
    const dialogButtons = screen.getAllByRole("button", { name: /^reactivar$/i });
    await user.click(dialogButtons[dialogButtons.length - 1]);

    expect(reactivate).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Firulais se reactivó.")).toBeInTheDocument();
  });

  it("si la API falla muestra el error dentro del diálogo", async () => {
    reactivate.mockRejectedValue(new Error("boom"));
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /reactivar/i }));
    const dialogButtons = screen.getAllByRole("button", { name: /^reactivar$/i });
    await user.click(dialogButtons[dialogButtons.length - 1]);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});
