import { test, expect } from '@playwright/test';
import { createMockJwt, loginViaUi } from '../helpers/auth';
import { installPanelMockApi } from '../helpers/mockApi';

test.describe('Panel Web — Alta de mascota y propagación hacia App Mobile (UC-05, UC-02)', () => {
  test('acceso directo desde Clientes redirige correctamente a /pets/nueva con el dueño precargado (DEF-M1-001)', async ({
    page,
  }) => {
    await installPanelMockApi(page);
    await loginViaUi(page, 'recepcion@vetconecta.cl', 'Vetconecta2026!');
    await expect(page).toHaveURL(/\/$/);

    await page.goto('/clients');
    await expect(page.getByText('Owner One')).toBeVisible();

    await page.getByRole('button', { name: 'Agregar mascota a Owner One' }).click();
    await expect(page).toHaveURL(/\/pets\/nueva\?clientId=22222222-2222-2222-2222-222222222222$/);
    await expect(page.getByRole('heading', { name: 'Nueva mascota' })).toBeVisible();
    await expect(page.getByText('Owner One')).toBeVisible();
    await expect(page.getByText('12.345.678-9')).toBeVisible();
  });

  test('crea una mascota nueva desde Pacientes, calcula edad (BR-2) y queda visible para el dueño', async ({
    page,
  }) => {
    await installPanelMockApi(page);
    await loginViaUi(page, 'recepcion@vetconecta.cl', 'Vetconecta2026!');
    await expect(page).toHaveURL(/\/$/);

    await page.goto('/pets');
    await page.getByRole('button', { name: /nueva mascota/i }).click();
    await expect(page).toHaveURL(/\/pets\/nueva$/);

    // Validación de campos requeridos al intentar guardar vacío
    await page.getByRole('button', { name: 'Registrar mascota' }).click();
    await expect(page.getByText(/selecciona el dueño/i)).toBeVisible();

    // Seleccionar dueño en OwnerPicker
    const ownerSearch = page.getByPlaceholder('Buscar dueño por nombre o RUT...');
    await ownerSearch.fill('12.345');
    await page.getByRole('button', { name: /Owner One/i }).click();

    await page.getByLabel('Nombre').fill('Rocky E2E');
    await page.getByLabel('Especie').selectOption('dog');
    await page.getByLabel('Raza').fill('Quiltro');
    await page.getByLabel('Sexo').selectOption('male');
    await page.getByLabel('Fecha de nacimiento').fill('2024-06-15');
    await expect(page.getByText(/Edad:/)).toBeVisible();

    await page.getByLabel('Color / señas (opcional)').fill('Negro con pecho blanco');
    await page.getByLabel('Microchip (opcional)').fill('985112009998877');

    await page.getByRole('button', { name: 'Registrar mascota' }).click();

    await expect(page).toHaveURL(/\/pets\/33333333-3333-3333-3333-/);
    await expect(page.getByRole('heading', { name: 'Rocky E2E' })).toBeVisible();
    await expect(page.getByText('Rocky E2E se registró como paciente.')).toBeVisible();
    await expect(page.getByText('Quiltro')).toBeVisible();

    // Flujo cruzado Panel -> App Mobile: consultar GET /v1/clients/me/pets como owner
    const ownerToken = createMockJwt('owner');
    const mobilePets = await page.evaluate(async (token) => {
      const res = await fetch('/v1/clients/me/pets', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return { status: res.status, data: await res.json() };
    }, ownerToken);

    expect(mobilePets.status).toBe(200);
    expect(
      (mobilePets.data as Array<{ name: string }>).some((pet) => pet.name === 'Rocky E2E'),
    ).toBe(true);
  });
});
