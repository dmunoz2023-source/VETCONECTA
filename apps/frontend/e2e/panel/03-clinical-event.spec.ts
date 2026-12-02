import { test, expect } from '@playwright/test';
import { createMockJwt, loginViaUi } from '../helpers/auth';
import { installPanelMockApi } from '../helpers/mockApi';

test.describe('Panel Web — Registrar evento clínico y propagación al carnet (UC-06, UC-08, BR-14)', () => {
  test('veterinario accede a atención clínica de la mascota y recepción queda bloqueada (BR-14)', async ({
    page,
  }) => {
    await installPanelMockApi(page);

    // 1. Veterinario entra a ficha del paciente y abre Registrar evento
    await loginViaUi(page, 'veterinario@vetconecta.cl', 'Vetconecta2026!');
    await expect(page).toHaveURL(/\/$/);

    await page.goto('/pets/33333333-3333-3333-3333-333333333331');
    await expect(page.getByRole('heading', { name: 'Polo' })).toBeVisible();

    await page.getByRole('button', { name: /registrar evento/i }).click();
    await expect(page).toHaveURL(/\/pets\/33333333-3333-3333-3333-333333333331\/atencion$/);

    // Si I2 ya integró el formulario, llenarlo; en develop actual valida el placeholder protegido por rol
    const hasEventForm = (await page.locator('form').count()) > 0;
    if (hasEventForm) {
      await page.getByLabel(/motivo|razón/i).fill('Control E2E');
      await page.getByRole('button', { name: /guardar|registrar/i }).click();
    } else {
      await expect(page.getByRole('heading', { name: 'Registrar evento clinico' })).toBeVisible();
    }

    // 2. Verificación end-to-end del contrato POST /v1/clinical/events -> GET carnet dueño (BR-3, BR-6)
    const eventPostResult = await page.evaluate(async () => {
      const vetToken = localStorage.getItem('jwt_token');
      const createRes = await fetch('/v1/clinical/events', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${vetToken}`,
        },
        body: JSON.stringify({
          petId: '33333333-3333-3333-3333-333333333331',
          type: 'checkup',
          date: new Date().toISOString(),
          weightKg: 13.2,
          temperatureC: 38.6,
          reason: 'Control post vacuna E2E',
          notes: 'Evolución favorable.',
        }),
      });
      return { status: createRes.status, body: await createRes.json() };
    });

    expect(eventPostResult.status).toBe(201);

    const ownerToken = createMockJwt('owner');
    const ownerCarnetResult = await page.evaluate(async (token) => {
      const carnetRes = await fetch('/v1/clinical/pets/33333333-3333-3333-3333-333333333331/carnet', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return { status: carnetRes.status, events: await carnetRes.json() };
    }, ownerToken);

    expect(ownerCarnetResult.status).toBe(200);
    expect(
      (ownerCarnetResult.events as Array<{ reason: string }>).some(
        (ev) => ev.reason === 'Control post vacuna E2E',
      ),
    ).toBe(true);

    // 3. Recepción no puede acceder a /pets/:id/atencion (ProtectedRoute BR-14)
    await page.evaluate(() => localStorage.clear());
    await loginViaUi(page, 'recepcion@vetconecta.cl', 'Vetconecta2026!');
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/pets/33333333-3333-3333-3333-333333333331/atencion');
    await expect(page).toHaveURL(/\/$/);
  });
});
