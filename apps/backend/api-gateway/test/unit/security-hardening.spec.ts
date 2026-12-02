import 'reflect-metadata';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  BadRequestException,
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IsString } from 'class-validator';
import { isPublicRoute } from '../../src/auth/public-routes';
import { buildCorsOptions, resolveAllowedOrigins } from '../../src/config/cors.config';
import { BlockInternalMiddleware } from '../../src/proxy/block-internal.middleware';
import { Roles } from '@app/shared/decorators/roles.decorator';
import { InternalKeyGuard } from '@app/shared/guards/internal-key.guard';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { OwnershipGuard } from '@app/shared/guards/ownership.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';

class SampleDto {
  @IsString()
  name!: string;
}

class SampleProtectedController {
  @Roles('vet', 'admin')
  handler() {
    return true;
  }
}

function makeHttpContext(request: Record<string, unknown>, handler?: Function, targetClass?: Function): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => handler ?? SampleProtectedController.prototype.handler,
    getClass: () => targetClass ?? SampleProtectedController,
  } as unknown as ExecutionContext;
}

describe('Endurecimiento de Seguridad [M3]', () => {
  describe('Rutas públicas vs protegidas en Gateway', () => {
    it.each([
      ['POST', '/v1/auth/login'],
      ['POST', '/v1/auth/register'],
      ['POST', '/v1/auth/refresh'],
      ['GET', '/v1/catalog/clinic/contact'],
      ['GET', '/docs'],
      ['GET', '/docs-json'],
    ])('permite %s %s sin JWT', (method, path) => {
      expect(isPublicRoute(method, path)).toBe(true);
    });

    it.each([
      ['GET', '/v1/auth/me'],
      ['POST', '/v1/auth/logout'],
      ['PATCH', '/v1/auth/password'],
      ['GET', '/v1/clients'],
      ['GET', '/v1/clients/me'],
      ['PUT', '/v1/clients/me'],
      ['PATCH', '/v1/clients/me'],
      ['PUT', '/v1/clients/me/password'],
      ['PUT', '/v1/clients/client-1'],
      ['GET', '/v1/pets/pet-1'],
      ['POST', '/v1/clinical/events'],
      ['GET', '/v1/clinical/pets/pet-1/carnet'],
      ['GET', '/v1/scheduling/appointments/me'],
      ['GET', '/v1/scheduling/availability'],
      ['GET', '/v1/catalog/vets'],
      ['GET', '/v1/catalog/specialties'],
      ['GET', '/v1/catalog/clinic'],
      ['GET', '/v1/notifications'],
    ])('exige JWT para %s %s', (method, path) => {
      expect(isPublicRoute(method, path)).toBe(false);
    });
  });

  describe('BlockInternalMiddleware', () => {
    const middleware = new BlockInternalMiddleware();

    it.each([
      '/internal/clients/by-rut/123',
      '/INTERNAL/pets/1',
      '/v1/clients/internal/test',
      '/internal/auth/users/u1/password',
      '/internal/auth/users/u1/email',
    ])(
      'bloquea %s con HTTP 403 FORBIDDEN_RESOURCE',
      (url) => {
        const json = jest.fn();
        const status = jest.fn().mockReturnValue({ json });
        const next = jest.fn();

        middleware.use(
          { originalUrl: url, headers: { 'x-request-id': 'req-1' } } as any,
          { status } as any,
          next,
        );

        expect(next).not.toHaveBeenCalled();
        expect(status).toHaveBeenCalledWith(403);
        expect(json).toHaveBeenCalledWith(
          expect.objectContaining({ statusCode: 403, error: 'FORBIDDEN_RESOURCE' }),
        );
      },
    );

    it('deja continuar rutas externas legítimas', () => {
      const next = jest.fn();
      middleware.use({ originalUrl: '/v1/clients/me', headers: {} } as any, {} as any, next);
      expect(next).toHaveBeenCalledTimes(1);
    });
  });

  describe('CORS estricto limitado al dominio del panel', () => {
    it('filtra wildcard "*" y normaliza barras finales', () => {
      const origins = resolveAllowedOrigins({
        CORS_ORIGIN: 'https://panel.vetconecta.cl/, *, https://admin.vetconecta.cl',
      } as unknown as NodeJS.ProcessEnv);

      expect(origins).toEqual(['https://panel.vetconecta.cl', 'https://admin.vetconecta.cl']);
    });

    it('acepta solo el origen del panel y rechaza orígenes externos no autorizados', () => {
      const cors = buildCorsOptions({
        CORS_ORIGIN: 'https://panel.vetconecta.cl',
      } as unknown as NodeJS.ProcessEnv);
      const originFn = cors.origin as (
        origin: string | undefined,
        cb: (err: Error | null, allow?: boolean) => void,
      ) => void;

      const allowPanel = jest.fn();
      originFn('https://panel.vetconecta.cl', allowPanel);
      expect(allowPanel).toHaveBeenCalledWith(null, true);

      const rejectEvil = jest.fn();
      originFn('https://evil.example.com', rejectEvil);
      expect(rejectEvil).toHaveBeenCalledWith(null, false);

      const allowMobileNative = jest.fn();
      originFn(undefined, allowMobileNative);
      expect(allowMobileNative).toHaveBeenCalledWith(null, true);

      expect(cors.methods).toContain('PUT');
      expect(cors.credentials).toBe(true);
    });
  });

  describe('Guardas compartidas (libs/shared)', () => {
    it('JwtHeadersGuard rechaza cabeceras faltantes o rol desconocido', () => {
      const guard = new JwtHeadersGuard();

      expect(() => guard.canActivate(makeHttpContext({ headers: {} }))).toThrow(UnauthorizedException);
      expect(() =>
        guard.canActivate(
          makeHttpContext({ headers: { 'x-user-id': 'u1', 'x-user-role': 'superuser' } }),
        ),
      ).toThrow(UnauthorizedException);

      const req = {
        headers: {
          'x-user-id': 'u1',
          'x-user-role': 'owner',
          'x-user-email': 'dueno@vetconecta.cl',
          'x-client-id': 'c1',
        },
      } as Record<string, unknown>;
      expect(guard.canActivate(makeHttpContext(req))).toBe(true);
      expect(req.user).toEqual({
        sub: 'u1',
        email: 'dueno@vetconecta.cl',
        role: 'owner',
        clientId: 'c1',
      });
    });

    it('RolesGuard aplica @Roles (BR-14)', () => {
      const guard = new RolesGuard(new Reflector());

      expect(guard.canActivate(makeHttpContext({ user: { sub: '1', role: 'vet' } }))).toBe(true);
      expect(() =>
        guard.canActivate(makeHttpContext({ user: { sub: '1', role: 'owner' } })),
      ).toThrow(ForbiddenException);
    });

    it('OwnershipGuard impide a un owner acceder a :clientId o :userId ajeno (BR-8)', () => {
      const guard = new OwnershipGuard();

      expect(
        guard.canActivate(
          makeHttpContext({
            user: { sub: 'user-1', role: 'owner', clientId: 'client-1' },
            params: { clientId: 'client-1', userId: 'user-1' },
          }),
        ),
      ).toBe(true);

      expect(() =>
        guard.canActivate(
          makeHttpContext({
            user: { sub: 'user-1', role: 'owner', clientId: 'client-1' },
            params: { clientId: 'client-2' },
          }),
        ),
      ).toThrow(ForbiddenException);

      expect(() =>
        guard.canActivate(
          makeHttpContext({
            user: { sub: 'user-1', role: 'owner', clientId: 'client-1' },
            params: { userId: 'user-2' },
          }),
        ),
      ).toThrow(ForbiddenException);

      expect(
        guard.canActivate(
          makeHttpContext({
            user: { sub: 'admin-1', role: 'admin' },
            params: { clientId: 'client-2' },
          }),
        ),
      ).toBe(true);
    });

    it('InternalKeyGuard valida secreto en tiempo constante y rechaza secreto vacío', () => {
      const guard = new InternalKeyGuard();
      const prevKey = process.env.INTERNAL_API_KEY;
      const prevLegacy = process.env.INTERNAL_KEY;

      delete process.env.INTERNAL_API_KEY;
      delete process.env.INTERNAL_KEY;
      expect(() =>
        guard.canActivate(makeHttpContext({ headers: { 'x-internal-key': 'any' } })),
      ).toThrow(UnauthorizedException);

      process.env.INTERNAL_API_KEY = 'super-internal-secret';
      expect(() =>
        guard.canActivate(makeHttpContext({ headers: { 'x-internal-key': 'wrong' } })),
      ).toThrow(UnauthorizedException);
      expect(
        guard.canActivate(makeHttpContext({ headers: { 'x-internal-key': 'super-internal-secret' } })),
      ).toBe(true);

      process.env.INTERNAL_API_KEY = prevKey;
      process.env.INTERNAL_KEY = prevLegacy;
    });
  });

  describe('Validación global con whitelist y forbidNonWhitelisted', () => {
    it('rechaza campos no permitidos (ej. role inyectado en payload)', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      await expect(
        pipe.transform(
          { name: 'Max', role: 'admin' },
          { type: 'body', metatype: SampleDto },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('todos los 7 servicios del backend configuran ValidationPipe con whitelist y forbidNonWhitelisted (y helmet en gateway)', () => {
      const services = [
        'api-gateway',
        'auth-service',
        'clients-pets-service',
        'clinic-catalog-service',
        'clinical-records-service',
        'notifications-service',
        'scheduling-service',
      ];

      for (const service of services) {
        const mainSource = readFileSync(
          join(__dirname, '..', '..', '..', service, 'src', 'main.ts'),
          'utf8',
        );
        expect(mainSource).toContain('whitelist: true');
        expect(mainSource).toContain('forbidNonWhitelisted: true');
        if (service === 'api-gateway') {
          expect(mainSource).toContain('helmet(');
        }
      }
    });
  });
});
