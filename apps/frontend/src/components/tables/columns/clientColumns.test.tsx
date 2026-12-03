import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { Client } from "../../../types/client.types";
import { can } from "../../../utils/permissions";
import { getClientColumns } from "./clientColumns";

const client: Client = {
  id: "client-1",
  rut: "12.345.678-5",
  firstName: "Camila",
  lastName: "Rojas",
  email: "camila@correo.cl",
  phone: null,
  address: null,
  district: null,
  active: true,
};

function renderActions(handlers: Parameters<typeof getClientColumns>[0]) {
  const column = getClientColumns(handlers).find((c) => c.key === "actions");
  return render(<div>{column?.render(client)}</div>);
}

describe("clientColumns - acciones", () => {
  it("muestra el botón de eliminar solo cuando la página entrega la acción", () => {
    renderActions({ onEdit: vi.fn(), onDelete: vi.fn() });

    expect(screen.getByRole("button", { name: "Eliminar a Camila Rojas" })).toBeInTheDocument();
  });

  it("oculta el botón de eliminar si no hay acción (roles que la API rechaza con 403)", () => {
    renderActions({ onEdit: vi.fn() });

    expect(screen.queryByRole("button", { name: "Eliminar a Camila Rojas" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar a Camila Rojas" })).toBeInTheDocument();
  });
});

describe("permiso deactivateClient (X5)", () => {
  it("solo el admin puede dar de baja un cliente, como DELETE /v1/clients/:id", () => {
    expect(can("admin", "deactivateClient")).toBe(true);
    expect(can("reception", "deactivateClient")).toBe(false);
    expect(can("vet", "deactivateClient")).toBe(false);
    expect(can(undefined, "deactivateClient")).toBe(false);
  });
});
