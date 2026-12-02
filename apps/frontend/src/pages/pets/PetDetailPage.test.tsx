import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Role } from "../../types/auth.types";
import type { Pet } from "../../types/pet.types";
import type { Permission } from "../../utils/permissions";
import { can } from "../../utils/permissions";
import PetDetailPage from "./PetDetailPage";

const reactivate = vi.fn();
let mockPet: Pet;
let mockRole: Role;

vi.mock("../../hooks/pets/usePet", () => ({
  usePet: () => ({ pet: mockPet, error: null, loading: false, deactivate: vi.fn(), reactivate }),
}));

vi.mock("../../hooks/auth/usePermissions", () => ({
  usePermissions: () => (permission: Permission) => can(mockRole, permission),
}));

const inactivePet: Pet = {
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
    mockPet = { ...inactivePet };
    mockRole = "admin";
  });

  it("el admin ve «Reactivar» en una mascota inactiva y no ve «Desactivar»", () => {
    renderPage();

    expect(screen.getByRole("button", { name: /reactivar/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /desactivar/i })).not.toBeInTheDocument();
  });

  it("no muestra «Reactivar» si la mascota está activa", () => {
    mockPet = { ...inactivePet, active: true };
    renderPage();

    expect(screen.queryByRole("button", { name: /reactivar/i })).not.toBeInTheDocument();
  });

  it.each(["reception", "vet"] as const)("%s no ve «Reactivar»", (role) => {
    mockRole = role;
    renderPage();

    expect(screen.queryByRole("button", { name: /reactivar/i })).not.toBeInTheDocument();
  });

  it("al pulsar «Reactivar» llama a reactivate", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /reactivar/i }));

    expect(reactivate).toHaveBeenCalledTimes(1);
  });

  it("si la API falla muestra el error", async () => {
    reactivate.mockRejectedValue(new Error("boom"));
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /reactivar/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/no se pudo reactivar/i);
  });

  it("al reactivar muestra un aviso de confirmación", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /reactivar/i }));

    expect(await screen.findByRole("status")).toHaveTextContent(/firulais se reactivó/i);
  });

  it("deshabilita «Reactivar» mientras la petición está en curso", async () => {
    let resolve: () => void = () => {};
    reactivate.mockReturnValue(new Promise<void>((r) => (resolve = r)));
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /reactivar/i }));

    const button = screen.getByRole("button", { name: /reactivando/i });
    expect(button).toBeDisabled();
    await user.click(button);
    expect(reactivate).toHaveBeenCalledTimes(1);

    resolve();
    expect(await screen.findByRole("button", { name: /^reactivar$/i })).toBeEnabled();
  });
});
