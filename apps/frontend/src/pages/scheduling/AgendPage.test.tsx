import { afterEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../context/AuthContext';
import { createMockJwt, type StaffRole } from '../../mocks/handlers';
import { server } from '../../mocks/server';
import { clearToken, setToken } from '../../utils/tokenStorage';
import AgendPage from './AgendPage';

function renderAgenda(role: StaffRole = 'reception', userId = 'v1') {
  setToken(createMockJwt(role, userId));
  return render(
    <MemoryRouter>
      <AuthProvider>
        <AgendPage />
      </AuthProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  clearToken();
});

describe('AgendPage (Visualización, enriquecimiento y filtros)', () => {
  it('debe renderizar las citas obtenidas desde MSW en la agenda', async () => {
    renderAgenda();

    expect(await screen.findByText(/Perlita/i)).toBeInTheDocument();
    expect(await screen.findByText(/Simba/i)).toBeInTheDocument();
  });

  it('enriquece citas del backend real que solo traen UUIDs (sin title, patientName ni vetName)', async () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 11, 0, 0).toISOString();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 11, 30, 0).toISOString();

    server.use(
      http.get('*/v1/scheduling/appointments', () =>
        HttpResponse.json({
          data: [
            {
              id: 'apt-real-only-ids',
              petId: 'pet-uuid-001',
              clientId: '22222222-2222-2222-2222-222222222222',
              vetUserId: 'v1',
              specialtyId: 'esp1',
              startTime: start,
              endTime: end,
              status: 'booked',
            },
          ],
        }),
      ),
    );

    renderAgenda();

    expect(await screen.findByText('Medicina General - Polo')).toBeInTheDocument();
    await userEvent.click(screen.getByText('Medicina General - Polo'));

    const dialog = screen.getByRole('heading', { name: 'Medicina General - Polo' }).closest('.vc-modal') as HTMLElement;
    expect(within(dialog).getByText('Polo')).toBeInTheDocument();
    expect(within(dialog).getByText('María González')).toBeInTheDocument();
    expect(within(dialog).getByText('Ricardo Silva')).toBeInTheDocument();
    expect(within(dialog).getByText('Medicina General')).toBeInTheDocument();
  });

  it('debe filtrar las citas por estado, veterinario, texto y limpiar filtros', async () => {
    const user = userEvent.setup();
    renderAgenda();

    await screen.findByText(/Perlita/i);

    const statusFilter = screen.getByLabelText('Filtrar por estado');
    await user.selectOptions(statusFilter, 'confirmada');

    await waitFor(() => {
      expect(screen.getByText(/Perlita/i)).toBeInTheDocument();
      expect(screen.queryByText(/Simba/i)).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /limpiar filtros/i }));
    await waitFor(() => {
      expect(screen.getByText(/Simba/i)).toBeInTheDocument();
    });

    const vetFilter = screen.getByLabelText('Filtrar por veterinario');
    await user.selectOptions(vetFilter, 'v2');

    await waitFor(() => {
      expect(screen.getByText(/Simba/i)).toBeInTheDocument();
      expect(screen.queryByText(/Perlita/i)).not.toBeInTheDocument();
    });

    await user.selectOptions(vetFilter, 'all');
    const searchInput = screen.getByPlaceholderText(/buscar paciente/i);
    await user.type(searchInput, 'Simba');

    await waitFor(() => {
      expect(screen.getByText(/Simba/i)).toBeInTheDocument();
      expect(screen.queryByText(/Perlita/i)).not.toBeInTheDocument();
    });
  });

  it('permite cambiar entre vista Semana y vista Día', async () => {
    const user = userEvent.setup();
    renderAgenda();
    await screen.findByText(/Perlita/i);

    const dayBtn = screen.getByRole('button', { name: /^Día$/ });
    const weekBtn = screen.getByRole('button', { name: /^Semana$/ });

    await user.click(dayBtn);
    expect(dayBtn).toHaveAttribute('aria-pressed', 'true');
    expect(weekBtn).toHaveAttribute('aria-pressed', 'false');

    await user.click(weekBtn);
    expect(weekBtn).toHaveAttribute('aria-pressed', 'true');
  });
});

/** [FIX-N4] DEF-M1-002 punto 2: los filtros salen del catálogo, no de ids fijos. */
describe('AgendPage (opciones y errores del catálogo)', () => {
  it('muestra en los filtros los veterinarios y especialidades de la API', async () => {
    renderAgenda();

    expect(await screen.findByRole('option', { name: 'Ricardo Silva' })).toHaveValue('v1');
    expect(screen.getByRole('option', { name: 'Elena Rostova' })).toHaveValue('v2');
    expect(screen.getByRole('option', { name: 'Inmunología' })).toHaveValue('esp2');
  });

  it('avisa si no se pudieron cargar los veterinarios, sin bloquear las citas', async () => {
    server.use(http.get('*/v1/catalog/vets', () => HttpResponse.json({ message: 'Error interno' }, { status: 500 })));
    renderAgenda();

    expect(await screen.findByText(/Los filtros y la reserva telefónica quedan sin opciones/i)).toBeInTheDocument();
    expect(await screen.findByText(/Perlita/i)).toBeInTheDocument();
  });
});

describe('NewPhoneBooking (flujo real con CreateCitaDto y conflicto 409)', () => {
  it('permite agendar eligiendo tutor, mascota, especialidad, veterinario y bloque disponible', async () => {
    const user = userEvent.setup();
    let capturedBody: unknown = null;

    server.use(
      http.post('*/v1/scheduling/appointments', async ({ request }) => {
        capturedBody = await request.json();
        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0).toISOString();
        const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 30, 0).toISOString();
        return HttpResponse.json(
          {
            id: 'apt-created-1',
            petId: 'pet-uuid-001',
            clientId: '22222222-2222-2222-2222-222222222222',
            vetUserId: 'v1',
            specialtyId: 'esp1',
            startTime: start,
            endTime: end,
            status: 'booked',
          },
          { status: 201 },
        );
      }),
    );

    renderAgenda();
    await screen.findByText(/Perlita/i);

    await user.click(screen.getByRole('button', { name: /agendar cita/i }));
    const modal = screen.getByRole('heading', { name: /agendar cita/i }).closest('.vc-modal') as HTMLElement;

    // Seleccionar dueño desde OwnerPicker
    const ownerResult = await within(modal).findByRole('button', { name: /María González/i });
    await user.click(ownerResult);

    // Mascota única ("Polo") se preselecciona tras cargar getClient
    const petSelect = await within(modal).findByLabelText(/Paciente \(Mascota\)/i);
    expect(petSelect).toHaveValue('pet-uuid-001');

    // Especialidad y veterinario
    await user.selectOptions(within(modal).getByLabelText(/Especialidad/i), 'esp1');
    const vetSelect = within(modal).getByLabelText(/Veterinario/i);
    await waitFor(() => expect(vetSelect).not.toBeDisabled());
    await user.selectOptions(vetSelect, 'v1');

    // Bloque disponible
    const slotBtn = await within(modal).findByRole('button', { name: /12:00/i });
    await user.click(slotBtn);

    await user.click(within(modal).getByRole('button', { name: /guardar reserva/i }));

    await waitFor(() => {
      expect(capturedBody).toMatchObject({
        petId: 'pet-uuid-001',
        vetUserId: 'v1',
        specialtyId: 'esp1',
      });
    });
    expect(await screen.findByText(/Cita agendada correctamente/i)).toBeInTheDocument();
  });

  it('muestra alerta HTTP 409 ante conflicto de horario y recarga la disponibilidad', async () => {
    const user = userEvent.setup();
    let availabilityCalls = 0;

    server.use(
      http.get('*/v1/scheduling/availability', ({ request }) => {
        availabilityCalls += 1;
        const from = new URL(request.url).searchParams.get('from') ?? '2026-12-03';
        return HttpResponse.json([
          { startTime: `${from}T09:00:00-03:00`, endTime: `${from}T09:30:00-03:00` },
        ]);
      }),
      http.post('*/v1/scheduling/appointments', () =>
        HttpResponse.json(
          { statusCode: 409, error: 'SLOT_ALREADY_TAKEN', message: 'Horario ya reservado' },
          { status: 409 },
        ),
      ),
    );

    renderAgenda();
    await screen.findByText(/Perlita/i);

    await user.click(screen.getByRole('button', { name: /agendar cita/i }));
    const modal = screen.getByRole('heading', { name: /agendar cita/i }).closest('.vc-modal') as HTMLElement;

    await user.click(await within(modal).findByRole('button', { name: /María González/i }));
    await within(modal).findByLabelText(/Paciente \(Mascota\)/i);
    await user.selectOptions(within(modal).getByLabelText(/Especialidad/i), 'esp1');
    const vetSelect = within(modal).getByLabelText(/Veterinario/i);
    await waitFor(() => expect(vetSelect).not.toBeDisabled());
    await user.selectOptions(vetSelect, 'v1');

    await user.click(await within(modal).findByRole('button', { name: /09:00/i }));
    await user.click(within(modal).getByRole('button', { name: /guardar reserva/i }));

    expect(await within(modal).findByRole('alert')).toHaveTextContent(/Conflicto de horario \(HTTP 409\)/i);
    await waitFor(() => expect(availabilityCalls).toBeGreaterThanOrEqual(2));
  });
});

describe('AppointmentDetail, bloqueos y permisos RBAC', () => {
  it('cambia estado a realizada, confirma cancelación y oculta acciones en citas cerradas', async () => {
    const user = userEvent.setup();
    renderAgenda();

    const perlitaCard = await screen.findByText(/Consulta General - Perlita/i);
    await user.click(perlitaCard);

    await user.click(screen.getByRole('button', { name: /Marcar Realizada/i }));
    expect(await screen.findByText(/Cita marcada como realizada/i)).toBeInTheDocument();

    // Reabrir Perlita (ya realizada) -> no debe mostrar botones de cierre/cancelación
    await user.click(screen.getByText(/Consulta General - Perlita/i));
    expect(screen.queryByRole('button', { name: /Marcar Realizada/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cancelar Cita/i })).not.toBeInTheDocument();
    await user.click(screen.getByText('Cerrar'));

    // Cancelar Simba con confirmación inline
    await user.click(screen.getByText(/Control Vacuna - Simba/i));
    await user.click(screen.getByRole('button', { name: /Cancelar Cita/i }));
    await user.click(screen.getByRole('button', { name: /Confirmar cancelación/i }));
    expect(await screen.findByText(/Cita cancelada y bloque horario liberado/i)).toBeInTheDocument();
  });

  it('el rol vet no ve agendar ni cancelar, no llama a /blocks y solo cierra sus propias citas', async () => {
    const user = userEvent.setup();
    let calledBlocks = false;

    server.use(
      http.get('*/v1/scheduling/vets/:vetId/blocks', () => {
        calledBlocks = true;
        return HttpResponse.json([]);
      }),
    );

    renderAgenda('vet', 'v1');
    await screen.findByText(/Consulta General - Perlita/i);

    expect(screen.queryByRole('button', { name: /agendar cita/i })).not.toBeInTheDocument();
    expect(calledBlocks).toBe(false);

    // Cita propia (v1): puede marcar realizada, pero no cancelar
    await user.click(screen.getByText(/Consulta General - Perlita/i));
    expect(screen.getByRole('button', { name: /Marcar Realizada/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cancelar Cita/i })).not.toBeInTheDocument();
    await user.click(screen.getByText('Cerrar'));

    // Cita ajena (v2): no puede cambiar estado ni cancelar
    await user.click(screen.getByText(/Control Vacuna - Simba/i));
    expect(screen.queryByRole('button', { name: /Marcar Realizada/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cancelar Cita/i })).not.toBeInTheDocument();
  });

  it('muestra bloqueos de día completo para recepción y abre su detalle', async () => {
    const user = userEvent.setup();
    const now = new Date();
    const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    server.use(
      http.get('*/v1/scheduling/vets/:vetId/blocks', ({ params }) => {
        if (params.vetId !== 'v1') return HttpResponse.json([]);
        return HttpResponse.json([
          {
            id: 'blk-today',
            vetUserId: 'v1',
            date: todayYmd,
            startTime: null,
            endTime: null,
            reason: 'training',
            notes: null,
            createdBy: null,
            createdAt: now.toISOString(),
          },
        ]);
      }),
    );

    renderAgenda('reception');

    const blockBtn = await screen.findByRole('button', { name: /Bloqueo · Capacitación/i });
    await user.click(blockBtn);
    expect(screen.getByText('Día completo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Gestionar en Config\. de agenda/i })).toBeInTheDocument();
  });
});
