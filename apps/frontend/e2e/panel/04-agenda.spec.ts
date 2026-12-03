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
    const vetSelect = page.locator('select').filter({ hasText: 'Todos los Veterinarios' });
    // [FIX-N4] Las opciones llegan del catálogo (GET /v1/catalog/vets del mock).
    await expect(vetSelect.locator('option[value="v2"]')).toHaveCount(1);
    await vetSelect.selectOption('v2');
    await expect(simbaCard).toBeVisible();
    await expect(perlitaCard).toHaveCount(0);
    await vetSelect.selectOption('all');

    // Filtro por estado
    const statusSelect = page.locator('select').filter({ hasText: 'Todos los Estados' });
    await statusSelect.selectOption('confirmada');
    await expect(perlitaCard).toBeVisible();
    await expect(simbaCard).toHaveCount(0);
    await statusSelect.selectOption('all');

    // Cambio de vista Semana -> Día -> Semana
    await page.getByRole('button', { name: 'Día', exact: true }).click();
    await page.getByRole('button', { name: 'Semana', exact: true }).click();
    await expect(perlitaCard).toBeVisible();
  });

  test('permite agendar cita manual y muestra alerta HTTP 409 ante conflicto de horario (BR-5)', async ({
    page,
  }) => {
    const today = todayDateInput();

    // 1. Reserva válida en horario libre (12:00 - 12:30 para v1)
    await page.getByRole('button', { name: '+ Agendar Cita' }).click();
    await expect(page.getByRole('heading', { name: /Reserva Telefónica/i })).toBeVisible();

    await page.getByPlaceholder('Ej. Perlita').fill('Toby');
    await page.getByPlaceholder('Ej. María González').fill('Owner Three');
    await page.getByPlaceholder('+56 9 8765 4321').fill('+56933333333');
    // [FIX-N4] Veterinario y especialidad vienen del catálogo y ya no tienen valor por defecto.
    await page.getByLabel('Veterinario').selectOption('v1');
    await page.getByLabel('Especialidad').selectOption('esp1');
    await page.getByLabel('Fecha').fill(today);
    await page.getByLabel('Hora Inicio').fill('12:00');
    await page.getByLabel('Hora Fin').fill('12:30');
    await page.getByRole('button', { name: 'Guardar Reserva' }).click();

    await expect(
      page.locator('[class*="eventCard"]').filter({ hasText: /Medicina General - Toby/i }),
    ).toBeVisible();

    // 2. Intentar reservar sobre bloque ocupado (09:00 - 09:30 para v1) -> 409 BR-5
    await page.getByRole('button', { name: '+ Agendar Cita' }).click();
    await page.getByPlaceholder('Ej. Perlita').fill('Duplicado');
    await page.getByPlaceholder('Ej. María González').fill('Cliente Conflicto');
    await page.getByPlaceholder('+56 9 8765 4321').fill('+56944444444');
    await page.getByLabel('Veterinario').selectOption('v1');
    await page.getByLabel('Especialidad').selectOption('esp1');
    await page.getByLabel('Fecha').fill(today);
    await page.getByLabel('Hora Inicio').fill('09:00');
    await page.getByLabel('Hora Fin').fill('09:30');
    await page.getByRole('button', { name: 'Guardar Reserva' }).click();

    await expect(page.getByRole('alert')).toContainText(/Conflicto de Horario \(HTTP 409\)/i);
    await page.getByRole('button', { name: 'Cancelar' }).click();
  });

  test('permite marcar una cita como realizada y cancelar otra desde el modal de detalle', async ({
    page,
  }) => {
    const perlitaCard = page.locator('[class*="eventCard"]').filter({ hasText: /Consulta General - Perlita/i });
    const simbaCard = page.locator('[class*="eventCard"]').filter({ hasText: /Control Vacuna - Simba/i });

    // Marcar Perlita como realizada
    await perlitaCard.click();
    await expect(page.getByRole('button', { name: 'Marcar Realizada' })).toBeVisible();
    await page.getByRole('button', { name: 'Marcar Realizada' }).click();
    await expect(perlitaCard).toContainText(/09:00 - 09:30 \| realizada/i);

    // Cancelar Simba
    await simbaCard.click();
    await expect(page.getByRole('button', { name: 'Cancelar Cita' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar Cita' }).click();
    await expect(simbaCard).toContainText(/10:30 - 11:00 \| cancelada/i);
  });
});
