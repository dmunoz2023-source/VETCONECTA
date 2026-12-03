/** [M6] Ejemplos de respuesta de Swagger de auth-service (datos del seed de desarrollo). */

const TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...';

export const REGISTER_EXAMPLE = {
  id: 'da80736e-796e-4554-9a31-3f13c56a805d',
  email: 'nuevo.dueno@correo.cl',
  role: 'owner',
  status: 'active',
  emailVerifiedAt: null,
  lastLoginAt: null,
  createdAt: '2026-12-02T19:49:17.709Z',
  updatedAt: '2026-12-02T19:49:17.709Z',
};

export const LOGIN_EXAMPLE = {
  id: '55555555-5555-5555-5555-555555555553',
  email: 'dueno1@vetconecta.cl',
  role: 'owner',
  status: 'active',
  emailVerifiedAt: '2026-12-02T19:42:51.609Z',
  lastLoginAt: '2026-12-02T19:49:17.455Z',
  createdAt: '2026-12-02T19:42:51.609Z',
  updatedAt: '2026-12-02T19:49:17.456Z',
  accessToken: TOKEN,
  refreshToken: TOKEN,
  expiresIn: 900,
};

export const REFRESH_EXAMPLE = { accessToken: TOKEN, refreshToken: TOKEN, expiresIn: 900 };

export const LOGOUT_EXAMPLE = { message: 'Sesión cerrada correctamente' };

export const PASSWORD_CHANGED_EXAMPLE = { message: 'Contraseña actualizada correctamente' };
