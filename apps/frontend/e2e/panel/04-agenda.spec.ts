import { test, expect } from '@playwright/test';
import { loginViaUi } from '../helpers/auth';
import { installPanelMockApi } from '../helpers/mockApi';

function todayDateInput(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

test.describe('Panel Web — Agenda clínica, filtros, reserva manual, conflicto 409 y estados (UC-03, UC-07)', () => {
  test.beforeEach(async ({ page }) => {
    await installPanelMockApi(page);
    await loginViaUi(page, 'recepcion@vetconecta.cl', 'Vetconecta2026!');
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/agend');
    await expect(
      page.locator('[class*="eventCard"]').filter({ hasText: /Consulta General - Perlita/i }),
    ).toBeVisible();
  });

  test('filtra citas por texto, veterinario, estado y alterna vista Semana/Día', async ({ page }) => {
    const perlitaCard = page.locator('[class*="eventCard"]').filter({ hasText: /Consulta General - Perlita/i });
    const simbaCard = page.locator('[class*="eventCard"]').filter({ hasText: /Control Vacuna - Simba/i });

    await expect(simbaCard).toBeVisible();

    // Filtro de texto
    const search = page.getByPlaceholder('Buscar paciente, tutor o profesional...');
    await search.fill('Simba');
    await expect(simbaCard).toBeVisible();
    await expect(perlitaCard).toHaveCount(0);
    await search.fill('');

    // Filtro por veterinario
    const vetSelect = page.getByLabel('Filtrar por veterinario');
    await expect(vetSelect.locator('option[value="v2"]')).toHaveCount(1);
    await vetSelect.selectOption('v2');
    await expect(simbaCard).toBeVisible();
    await expect(perlitaCard).toHaveCount(0);
    await vetSelect.selectOption('all');

    // Filtro por estado
    const statusSelect = page.getByLabel('Filtrar por estado');
    await statusSelect.selectOption('confirmada');
    await expect(perlitaCard).toBeVisible();
    await expect(simbaCard).toHaveCount(0);
    await statusSelect.selectOption('all');

    // Cambio de vista Semana -> Día -> Semana
    await page.getByRole('button', { name: 'Día', exact: true }).click();
    await page.getByRole('button', { name: 'Semana', exact: true }).click();
    await expect(perlitaCard).toBeVisible();
  });

  test('permite agendar cita manual con bloques reales y muestra alerta HTTP 409 ante conflicto (BR-5)', async ({
    page,
  }) => {
    const today = todayDateInput();

    // 1. Reserva válida en horario libre (12:00 - 12:30 para v1, mascota Polo de Owner One)
    await page.getByRole('button', { name: /agendar cita/i }).click();
    const modal = page.locator('.vc-modal');
    await expect(modal.getByRole('heading', { name: 'Agendar cita' })).toBeVisible();

    await modal.getByRole('button', { name: /Owner One/i }).click();
    await modal.getByLabel('Paciente (Mascota)').selectOption('33333333-3333-3333-3333-333333333331');
    await modal.getByLabel('Especialidad').selectOption('esp1');
    await modal.getByLabel('Veterinario').selectOption('v1');
    await modal.getByLabel('Fecha').fill(today);
    await modal.getByRole('button', { name: /12:00/i }).click();
    await modal.getByRole('button', { name: 'Guardar reserva' }).click();

    await expect(
      page.locator('[class*="eventCard"]').filter({ hasText: /Medicina General - Polo/i }),
    ).toBeVisible();

    // 2. Intentar reservar sobre bloque ocupado (09:00 - 09:30 para v1) -> 409 BR-5
    await page.getByRole('button', { name: /agendar cita/i }).click();
    const conflictModal = page.locator('.vc-modal');
    await conflictModal.getByRole('button', { name: /Owner One/i }).click();
    await conflictModal.getByLabel('Paciente (Mascota)').selectOption('33333333-3333-3333-3333-333333333331');
    await conflictModal.getByLabel('Especialidad').selectOption('esp1');
    await conflictModal.getByLabel('Veterinario').selectOption('v1');
    await conflictModal.getByLabel('Fecha').fill(today);
    await conflictModal.getByRole('button', { name: /09:00/i }).click();
    await conflictModal.getByRole('button', { name: 'Guardar reserva' }).click();

    await expect(conflictModal.getByRole('alert')).toContainText(/Conflicto de horario \(HTTP 409\)/i);
    await conflictModal.getByRole('button', { name: 'Cancelar' }).click();
  });

  test('permite marcar una cita como realizada y cancelar otra con confirmación desde el detalle', async ({
    page,
  }) => {
    const perlitaCard = page.locator('[class*="eventCard"]').filter({ hasText: /Consulta General - Perlita/i });
    const simbaCard = page.locator('[class*="eventCard"]').filter({ hasText: /Control Vacuna - Simba/i });

    // Marcar Perlita como realizada
    await perlitaCard.click();
    await expect(page.getByRole('button', { name: 'Marcar Realizada' })).toBeVisible();
    await page.getByRole('button', { name: 'Marcar Realizada' }).click();
    await expect(perlitaCard).toContainText(/09:00 - 09:30 \| Realizada/i);

    // Cancelar Simba con confirmación inline
    await simbaCard.click();
    await expect(page.getByRole('button', { name: 'Cancelar Cita' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar Cita' }).click();
    await page.getByRole('button', { name: 'Confirmar cancelación' }).click();
    await expect(simbaCard).toContainText(/10:30 - 11:00 \| Cancelada/i);
  });
});
