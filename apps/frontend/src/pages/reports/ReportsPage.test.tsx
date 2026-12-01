import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Sidebar from '../../components/common/Sidebar/Sidebar';
import { AuthContext } from '../../context/auth.context';
import { server } from '../../mocks/server';
import ProtectedRoute from '../../router/ProtectedRoute';
import type { Role } from '../../types/auth.types';
import { rolesFor } from '../../utils/permissions';
import ReportsPage from './ReportsPage';

const VET_A = 'vet-a';
const VET_B = 'vet-b';
const CONSULTA = 'spec-consulta';

const emptyDistribution = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
const RATINGS: Record<string, object> = {
  all: { average: 4.33, total: 3, distribution: { ...emptyDistribution, '3': 1, '5': 2 } },
  [VET_A]: { average: 5, total: 2, distribution: { ...emptyDistribution, '5': 2 } },
  [VET_B]: { average: null, total: 0, distribution: emptyDistribution },
};
const COUNTS = { total: 7, booked: 1, completed: 3, cancelled: 2, noShow: 1 };

/** Registra las consultas que hace la página, para revisar los filtros enviados. */
let requests: URL[] = [];
const lastRequest = (path: string) => requests.filter((url) => url.pathname.endsWith(path)).at(-1);

const reportHandlers = () => [
  http.get('*/v1/catalog/vets', () =>
    HttpResponse.json([
      { userId: VET_A, firstName: 'Ana', lastName: 'Rojas' },
      { userId: VET_B, firstName: 'Bruno', lastName: 'Soto' },
    ]),
  ),
  http.get('*/v1/catalog/specialties', () => HttpResponse.json([{ id: CONSULTA, name: 'Consulta general' }])),
  http.get('*/v1/scheduling/ratings/summary', ({ request }) => {
    const url = new URL(request.url);
    requests.push(url);
    return HttpResponse.json(RATINGS[url.searchParams.get('vetUserId') ?? 'all']);
  }),
  http.get('*/v1/scheduling/ratings', ({ request }) => {
    requests.push(new URL(request.url));
    return HttpResponse.json({
      data: [
        { id: 'r1', stars: 5, comment: 'Excelente atención', vetUserId: VET_A, createdAt: '2026-12-01T02:30:00.000Z' },
        { id: 'r2', stars: 3, comment: null, vetUserId: VET_A, createdAt: '2026-11-20T12:00:00.000Z' },
      ],
      meta: { total: 2, page: 1, limit: 50, totalPages: 1 },
    });
  }),
  http.get('*/v1/scheduling/appointments/summary', ({ request }) => {
    const url = new URL(request.url);
    requests.push(url);
    return HttpResponse.json({
      groupBy: url.searchParams.get('groupBy'),
      totals: COUNTS,
      byPeriod: [{ period: '2026-11-01', ...COUNTS }],
      bySpecialty: [{ specialtyId: CONSULTA, ...COUNTS }],
    });
  }),
];

beforeAll(() => {
  // jsdom no trae ResizeObserver, que Recharts usa para medir el contenedor.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterAll(() => {
  vi.unstubAllGlobals();
});
beforeEach(() => {
  requests = [];
  server.use(...reportHandlers());
});

const renderPage = () => render(<ReportsPage />);

/** Celdas de la fila de una tabla que empieza con ese texto. */
const rowCells = (table: HTMLElement, name: string) =>
  within(within(table).getByRole('cell', { name }).closest('tr')!)
    .getAllByRole('cell')
    .map((cell) => cell.textContent);

const kpi = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling!.textContent;

describe('Panel de reportes [L2]', () => {
  it('muestra el promedio general, los comentarios y el promedio de cada veterinario', async () => {
    renderPage();

    expect(await screen.findByText('4,33 ★')).toBeInTheDocument();
    expect(screen.getByText('3 valoraciones')).toBeInTheDocument();
    expect(screen.getByText('Excelente atención')).toBeInTheDocument();
    // La fecha del comentario es la de la clínica, aunque en UTC ya sea el día siguiente.
    expect(screen.getByText(/Ana Rojas · 30-11-2026/)).toBeInTheDocument();

    const bruno = await screen.findByRole('cell', { name: 'Bruno Soto' });
    const table = bruno.closest('table')!;
    expect(rowCells(table, 'Ana Rojas')).toEqual(['Ana Rojas', '5,00 ★', '2']);
    expect(rowCells(table, 'Bruno Soto')).toEqual(['Bruno Soto', 'Sin valoraciones', '0']);
  });

  it('muestra las citas por estado, por período y por especialidad', async () => {
    renderPage();

    expect(await screen.findByText('Total', { selector: 'dt' })).toBeInTheDocument();
    expect([kpi('Total'), kpi('Reservadas'), kpi('Realizadas'), kpi('Canceladas'), kpi('No asistió')]).toEqual(
      ['7', '1', '3', '2', '1'],
    );

    const byPeriod = screen.getByText('Ver tabla: citas por período').closest('details')!;
    expect(within(byPeriod).getByRole('cell', { name: 'nov 2026', hidden: true })).toBeInTheDocument();

    const bySpecialty = screen.getByText('Ver tabla: citas por especialidad').closest('details')!;
    expect(
      await within(bySpecialty).findByRole('cell', { name: 'Consulta general', hidden: true }),
    ).toBeInTheDocument();
  });

  it('el filtro por veterinario se aplica a las valoraciones y a las citas', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('option', { name: 'Ana Rojas' });

    await user.selectOptions(screen.getByLabelText('Veterinario'), VET_A);

    await waitFor(() => {
      expect(lastRequest('/appointments/summary')?.searchParams.get('vetUserId')).toBe(VET_A);
      expect(lastRequest('/ratings')?.searchParams.get('vetUserId')).toBe(VET_A);
      expect(screen.getByText('2 valoraciones')).toBeInTheDocument();
    });
    // El promedio por veterinario muestra solo al filtrado.
    await waitFor(() => expect(screen.queryByRole('cell', { name: 'Bruno Soto' })).not.toBeInTheDocument());
  });

  it('las fechas usan los mismos días de la clínica en citas y valoraciones', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('4,33 ★');

    await user.type(screen.getByLabelText('Desde'), '2026-11-01');
    await user.type(screen.getByLabelText(/Hasta/), '2026-11-30');

    await waitFor(() => {
      const appointments = lastRequest('/appointments/summary')!.searchParams;
      expect([appointments.get('from'), appointments.get('to')]).toEqual(['2026-11-01', '2026-11-30']);
      const ratings = lastRequest('/ratings')!.searchParams;
      expect([ratings.get('from'), ratings.get('to')]).toEqual([
        '2026-11-01T03:00:00.000Z',
        '2026-12-01T02:59:59.999Z',
      ]);
    });
  });

  it('con un rango invertido avisa y no consulta con ese rango', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('4,33 ★');

    await user.type(screen.getByLabelText('Desde'), '2026-11-30');
    await user.type(screen.getByLabelText(/Hasta/), '2026-11-01');

    expect(screen.getByText('No puede ser anterior a la fecha inicial.')).toBeInTheDocument();
    expect(requests.some((url) => url.searchParams.get('to') === '2026-11-01')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));

    expect(screen.queryByText('No puede ser anterior a la fecha inicial.')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Desde')).toHaveValue('');
  });

  it('cambiar la agrupación vuelve a pedir las citas', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.selectOptions(await screen.findByLabelText('Agrupar'), 'week');

    await waitFor(() =>
      expect(lastRequest('/appointments/summary')?.searchParams.get('groupBy')).toBe('week'),
    );
  });

  it('sin datos lo dice en vez de mostrar un promedio o gráficos vacíos', async () => {
    server.use(
      http.get('*/v1/scheduling/ratings/summary', () =>
        HttpResponse.json({ average: null, total: 0, distribution: emptyDistribution }),
      ),
      http.get('*/v1/scheduling/ratings', () => HttpResponse.json({ data: [], meta: { totalPages: 0 } })),
      http.get('*/v1/scheduling/appointments/summary', () =>
        HttpResponse.json({
          groupBy: 'month',
          totals: { total: 0, booked: 0, completed: 0, cancelled: 0, noShow: 0 },
          byPeriod: [],
          bySpecialty: [],
        }),
      ),
    );
    renderPage();

    expect(await screen.findByText('No hay citas con estos filtros.')).toBeInTheDocument();
    expect(await screen.findByText('No hay comentarios con estos filtros.')).toBeInTheDocument();
    expect(screen.getByText('0 valoraciones')).toBeInTheDocument();
    expect(screen.queryByText('Citas por período')).not.toBeInTheDocument();
  });

  it('si fallan las citas muestra el error con reintento y conserva las valoraciones', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(
        '*/v1/scheduling/appointments/summary',
        () => HttpResponse.json({ message: 'Servicio no disponible.' }, { status: 503 }),
        { once: true },
      ),
    );
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Servicio no disponible.');
    expect(await screen.findByText('4,33 ★')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('Total', { selector: 'dt' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('Acceso al panel de reportes: solo admin [L2]', () => {
  const asRole = (role: Role, ui: React.ReactNode, path = '/') =>
    render(
      <AuthContext.Provider
        value={{
          user: { id: 'u1', email: `${role}@vetconecta.cl`, role },
          isAuthenticated: true,
          login: vi.fn(),
          logout: vi.fn(),
        }}
      >
        <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
      </AuthContext.Provider>,
    );

  const routes = (
    <Routes>
      <Route path="/" element={<p>Inicio del panel</p>} />
      <Route element={<ProtectedRoute allowedRoles={rolesFor('viewReports')} />}>
        <Route path="/reports" element={<p>Contenido de reportes</p>} />
      </Route>
    </Routes>
  );

  it.each(['vet', 'reception'] as const)('%s no ve el ítem del menú y no puede entrar', (role) => {
    const menu = asRole(role, <Sidebar collapsed={false} onToggle={() => {}} />);
    expect(screen.queryByRole('link', { name: 'Reportes' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Agenda' })).toBeInTheDocument();
    menu.unmount();

    asRole(role, routes, '/reports');
    expect(screen.getByText('Inicio del panel')).toBeInTheDocument();
  });

  it('admin ve el ítem del menú y entra a la pantalla', () => {
    const menu = asRole('admin', <Sidebar collapsed={false} onToggle={() => {}} />);
    expect(screen.getByRole('link', { name: 'Reportes' })).toBeInTheDocument();
    menu.unmount();

    asRole('admin', routes, '/reports');
    expect(screen.getByText('Contenido de reportes')).toBeInTheDocument();
  });
});
