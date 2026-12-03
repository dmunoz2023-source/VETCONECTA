import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import type { AffectedAppointment, VetBlock } from "../../../types/agenda.types";
import AffectedAppointmentsDialog from "./AffectedAppointmentsDialog";

const getPet = vi.fn();
const getClient = vi.fn();

vi.mock("../../../api/pets.api", () => ({ getPet: (id: string) => getPet(id) }));
vi.mock("../../../api/clients.api", () => ({ getClient: (id: string) => getClient(id) }));

const block: VetBlock = {
  id: "block-1",
  vetUserId: "vet-1",
  date: "2026-12-10",
  startTime: null,
  endTime: null,
  reason: "vacation",
  createdBy: null,
  createdAt: "2026-12-01T12:00:00.000Z",
};

const appointment = (id: string, petId: string, clientId: string): AffectedAppointment => ({
  id,
  petId,
  clientId,
  startTime: "2026-12-10T13:00:00.000Z",
  endTime: "2026-12-10T13:30:00.000Z",
  status: "booked",
});

describe("AffectedAppointmentsDialog - mascota y dueño de las citas afectadas", () => {
  beforeEach(() => {
    getPet.mockReset().mockImplementation((id: string) =>
      id === "pet-gone" ? Promise.reject(new Error("404")) : Promise.resolve({ id, name: id === "pet-1" ? "Firulais" : "Michi" }),
    );
    getClient.mockReset().mockResolvedValue({
      id: "client-1",
      firstName: "Ana",
      lastName: "Pérez",
      phone: "+56911111111",
      email: "ana@correo.cl",
    });
  });

  it("muestra la mascota, el dueño y su teléfono", async () => {
    render(
      <AffectedAppointmentsDialog block={block} appointments={[appointment("a-1", "pet-1", "client-1")]} onClose={vi.fn()} />,
    );

    expect(await screen.findByText(/Firulais · Ana Pérez/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "+56911111111" })).toHaveAttribute("href", "tel:+56911111111");
  });

  it("pide una sola vez cada mascota y cada dueño repetidos", async () => {
    render(
      <AffectedAppointmentsDialog
        block={block}
        appointments={[appointment("a-1", "pet-1", "client-1"), appointment("a-2", "pet-1", "client-1")]}
        onClose={vi.fn()}
      />,
    );

    expect(await screen.findAllByText(/Firulais · Ana Pérez/)).toHaveLength(2);
    expect(getPet).toHaveBeenCalledTimes(1);
    expect(getClient).toHaveBeenCalledTimes(1);
  });

  it("si una mascota no se puede consultar, muestra el resto igual", async () => {
    render(
      <AffectedAppointmentsDialog
        block={block}
        appointments={[appointment("a-1", "pet-gone", "client-1"), appointment("a-2", "pet-2", "client-1")]}
        onClose={vi.fn()}
      />,
    );

    const items = await screen.findAllByRole("listitem");
    expect(await within(items[0]).findByText(/Mascota no disponible · Ana Pérez/)).toBeInTheDocument();
    expect(within(items[1]).getByText(/Michi · Ana Pérez/)).toBeInTheDocument();
  });

  it("sin teléfono ofrece el correo", async () => {
    getClient.mockResolvedValue({ id: "client-1", firstName: "Ana", lastName: "Pérez", phone: null, email: "ana@correo.cl" });
    render(
      <AffectedAppointmentsDialog block={block} appointments={[appointment("a-1", "pet-1", "client-1")]} onClose={vi.fn()} />,
    );

    expect(await screen.findByRole("link", { name: "ana@correo.cl" })).toHaveAttribute("href", "mailto:ana@correo.cl");
  });
});
