import { isPublicRoute } from '../../src/auth/public-routes';
import { BlockInternalMiddleware } from '../../src/proxy/block-internal.middleware';

describe('API Gateway Security (Public Routes & BlockInternalMiddleware)', () => {
  it('debe permitir rutas públicas incluyendo POST /v1/auth/refresh', () => {
    expect(isPublicRoute('POST', '/v1/auth/login')).toBe(true);
    expect(isPublicRoute('POST', '/v1/auth/register')).toBe(true);
    expect(isPublicRoute('POST', '/v1/auth/refresh')).toBe(true);
    expect(isPublicRoute('GET', '/v1/catalog/clinic')).toBe(true);
  });

  it('debe exigir JWT en rutas privadas', () => {
    expect(isPublicRoute('POST', '/v1/auth/logout')).toBe(false);
    expect(isPublicRoute('GET', '/v1/auth/me')).toBe(false);
    expect(isPublicRoute('GET', '/v1/pets/123')).toBe(false);
  });

  it('debe bloquear rutas /internal/* con 403 Forbidden', () => {
    const middleware = new BlockInternalMiddleware();
    const req: any = { originalUrl: '/internal/pets/123', headers: {} };
    const statusJson = jest.fn();
    const res: any = { status: jest.fn(() => ({ json: statusJson })) };
    const next = jest.fn();

    middleware.use(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });
});
