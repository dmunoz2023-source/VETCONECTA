import type { APIRequestContext, Page } from '@playwright/test';

export type UserRole = 'admin' | 'vet' | 'reception' | 'owner';

export interface DecodedJwtPayload {
  sub?: string;
  email?: string;
  role?: string;
  clientId?: string;
  exp?: number;
  [key: string]: unknown;
}

function toBase64Url(input: string): string {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export function createMockJwt(
  role: UserRole,
  overrides: Record<string, unknown> = {},
): string {
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = toBase64Url(
    JSON.stringify({
      sub:
        role === 'vet'
          ? '55555555-5555-5555-5555-555555555551'
          : role === 'reception'
            ? '55555555-5555-5555-5555-555555555552'
            : role === 'admin'
              ? '11111111-1111-1111-1111-111111111111'
              : '55555555-5555-5555-5555-555555555553',
      email: `${role}@vetconecta.cl`,
      role,
      ...(role === 'owner'
        ? { clientId: '22222222-2222-2222-2222-222222222222' }
        : {}),
      exp: Math.floor(Date.now() / 1000) + 3600,
      ...overrides,
    }),
  );
  return `${header}.${payload}.mock-signature`;
}

export function decodeJwtPayload(token: string): DecodedJwtPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(Buffer.from(base64, 'base64').toString('utf8')) as DecodedJwtPayload;
  } catch {
    return null;
  }
}

export async function loginViaUi(
  page: Page,
  email: string,
  password: string,
): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
}

export async function apiLogin(
  request: APIRequestContext,
  apiBaseUrl: string,
  identifier: string,
  password: string,
): Promise<{ status: number; accessToken?: string; refreshToken?: string; body: Record<string, unknown> }> {
  const response = await request.post(`${apiBaseUrl}/v1/auth/login`, {
    data: { identifier, password },
  });
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return {
    status: response.status(),
    accessToken: typeof body.accessToken === 'string' ? body.accessToken : undefined,
    refreshToken: typeof body.refreshToken === 'string' ? body.refreshToken : undefined,
    body,
  };
}
