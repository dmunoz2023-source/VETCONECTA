import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import type { Pet } from "../../../types/pet.types";
import { getPetColumns } from "./petColumns";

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
  active: true,
  age: null,
};

function renderNameCell(pet: Pet) {
  const column = getPetColumns({ onView: vi.fn() }).find((c) => c.key === "name");
  return render(<div data-testid="cell">{column?.render(pet)}</div>);
}

describe("petColumns - columna «Paciente»", () => {
  it("marca con «Inactivo» una mascota dada de baja", () => {
    renderNameCell({ ...basePet, active: false });

    const cell = screen.getByTestId("cell");
    expect(within(cell).getByText("Firulais")).toBeInTheDocument();
    expect(within(cell).getByText("Inactivo")).toBeInTheDocument();
  });

  it("no muestra la etiqueta si la mascota está activa", () => {
    renderNameCell(basePet);

    expect(screen.queryByText("Inactivo")).not.toBeInTheDocument();
  });
});
