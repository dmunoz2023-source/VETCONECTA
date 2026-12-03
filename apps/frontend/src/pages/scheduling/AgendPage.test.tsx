import { describe, it, expect } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../../mocks/server';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import AgendPage from './AgendPage';

describe('AgendPage (Visualización de citas y filtros)', () => {
  const renderAgenda = () => {
    return render(
      <MemoryRouter>
        <AgendPage />
      </MemoryRouter>
    );
  };

  it('debe renderizar las citas obtenidas desde MSW en la agenda', async () => {
    renderAgenda();

    expect(await screen.findByText(/Perlita/i)).toBeInTheDocument();
    expect(await screen.findByText(/Simba/i)).toBeInTheDocument();
  });

  it('debe filtrar las citas mostradas al seleccionar un estado en los filtros', async () => {
    const user = userEvent.setup();
    renderAgenda();

    await screen.findByText(/Perlita/i);

    const statusFilter = screen.getByDisplayValue('Todos los Estados');
    await user.selectOptions(statusFilter, 'confirmada');

    await waitFor(() => {
      expect(screen.getByText(/Perlita/i)).toBeInTheDocument();
      expect(screen.queryByText(/Simba/i)).not.toBeInTheDocument();
    });
  });

  it('debe filtrar las citas por veterinario seleccionado', async () => {
    const user = userEvent.setup();
    renderAgenda();

    await screen.findByText(/Simba/i);

    const vetFilter = screen.getByDisplayValue('Todos los Veterinarios');
    await user.selectOptions(vetFilter, 'v2');

    await waitFor(() => {
      expect(screen.getByText(/Simba/i)).toBeInTheDocument();
      expect(screen.queryByText(/Perlita/i)).not.toBeInTheDocument();
    });
  });

  it('debe filtrar las citas mediante el buscador de texto', async () => {
    const user = userEvent.setup();
    renderAgenda();

    await screen.findByText(/Perlita/i);

    const searchInput = screen.getByPlaceholderText(/buscar paciente/i);
    await user.type(searchInput, 'Simba');

    await waitFor(() => {
      expect(screen.getByText(/Simba/i)).toBeInTheDocument();
      expect(screen.queryByText(/Perlita/i)).not.toBeInTheDocument();
    });
  });
});
/** [FIX-N4] DEF-M1-002 punto 2: los filtros salen del catálogo, no de ids fijos. */
describe('AgendPage (opciones del catálogo)', () => {
  it('muestra en los filtros los veterinarios y especialidades de la API', async () => {
    render(
      <MemoryRouter>
        <AgendPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('option', { name: 'Ricardo Silva' })).toHaveValue('v1');
    expect(screen.getByRole('option', { name: 'Elena Rostova' })).toHaveValue('v2');
    expect(screen.getByRole('option', { name: 'Inmunología' })).toHaveValue('esp2');
  });
});

describe('NewPhoneBooking (opciones del catálogo)', () => {
  it('la reserva telefónica ofrece los veterinarios de la API y no parte con uno fijo', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AgendPage />
      </MemoryRouter>
    );
    await screen.findByText(/Perlita/i);

    await user.click(screen.getByRole('button', { name: /agendar cita/i }));

    const dialog = await screen.findByText(/Reserva Telefónica/i);
    const form = dialog.closest('div')!.parentElement!;
    const [vetSelect, specialtySelect] = within(form).getAllByRole('combobox');
    expect(vetSelect).toHaveValue('');
    expect(specialtySelect).toHaveValue('');
    expect(within(vetSelect).getByRole('option', { name: 'Elena Rostova' })).toHaveValue('v2');
  });
});

describe('AgendPage (catálogo no disponible)', () => {
  it('avisa si no se pudieron cargar los veterinarios, en vez de dejar los filtros vacíos sin explicación', async () => {
    server.use(http.get('*/v1/catalog/vets', () => HttpResponse.json({ message: 'Error interno' }, { status: 500 })));
    render(
      <MemoryRouter>
        <AgendPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Los filtros y la reserva telefónica quedan sin opciones/i)).toBeInTheDocument();
    expect(await screen.findByText(/Perlita/i)).toBeInTheDocument();
  });
});
