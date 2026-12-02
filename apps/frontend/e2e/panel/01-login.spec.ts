import { test, expect } from '@playwright/test';
import { loginViaUi } from '../helpers/auth';
import { installPanelMockApi } from '../helpers/mockApi';

test.describe('Panel Web — Login y control de acceso por rol (UC-13, BR-14)', () => {
  test.beforeEach(async ({ page }) => {
    await installPanelMockApi(page);
  });

  test('muestra errores de validación al enviar el formulario vacío', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Iniciar Sesión' }).click();

    await expect(page.getByText(/ingresa tu correo/i)).toBeVisible();
    await expect(page.getByText(/ingresa tu contraseña/i)).toBeVisible();
  });

  test('muestra alerta cuando la API responde 401 por credenciales inválidas', async ({ page }) => {
    await loginViaUi(page, 'error@vetconecta.cl', 'ClaveIncorrecta123');

    await expect(page.getByRole('alert')).toContainText(/credenciales inválidas|incorrectos/i);
    const token = await page.evaluate(() => localStorage.getItem('jwt_token'));
    expect(token).toBeNull();
  });

  test('rechaza el ingreso al panel si la cuenta tiene rol owner (BR-14)', async ({ page }) => {
    await loginViaUi(page, 'dueno1@vetconecta.cl', 'Vetconecta2026!');

    await expect(page.getByRole('alert')).toContainText(/no tiene acceso al panel clínico/i);
    const token = await page.evaluate(() => localStorage.getItem('jwt_token'));
    expect(token).toBeNull();
  });

  test('redirige desde ruta protegida a /login y vuelve tras autenticar', async ({ page }) => {
    await page.goto('/pets');
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel('Email').fill('recepcion@vetconecta.cl');
    await page.getByLabel('Contraseña').fill('Vetconecta2026!');
    await page.getByRole('button', { name: 'Iniciar Sesión' }).click();

    await expect(page).toHaveURL(/\/pets$/);
    await expect(page.getByRole('heading', { name: 'Pacientes' })).toBeVisible();
  });

  test('aplica permisos diferenciados en UI para recepción, veterinario y administrador', async ({ page }) => {
    // 1. Recepción puede crear mascotas pero no registrar eventos ni desactivarlas
    await loginViaUi(page, 'recepcion@vetconecta.cl', 'Vetconecta2026!');
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/pets');
    await expect(page.getByRole('button', { name: /nueva mascota/i })).toBeVisible();

    await page.goto('/pets/33333333-3333-3333-3333-333333333331');
    await expect(page.getByRole('heading', { name: 'Polo' })).toBeVisible();
    await expect(page.getByRole('button', { name: /registrar evento/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /desactivar/i })).toHaveCount(0);

    // 2. Veterinario puede registrar evento pero no crear ni desactivar mascotas
    await page.evaluate(() => localStorage.clear());
    await loginViaUi(page, 'veterinario@vetconecta.cl', 'Vetconecta2026!');
    await page.goto('/pets');
    await expect(page.getByRole('button', { name: /nueva mascota/i })).toHaveCount(0);

    await page.goto('/pets/33333333-3333-3333-3333-333333333331');
    await expect(page.getByRole('button', { name: /registrar evento/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /desactivar/i })).toHaveCount(0);

    // 3. Administrador ve botón de baja lógica (Desactivar)
    await page.evaluate(() => localStorage.clear());
    await loginViaUi(page, 'admin@vetconecta.cl', 'Vetconecta2026!');
    await page.goto('/pets/33333333-3333-3333-3333-333333333331');
    await expect(page.getByRole('button', { name: /desactivar/i })).toBeVisible();
  });
});
