import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InternalKeyGuard } from './internal-key.guard';

const contextWith = (headers: Record<string, unknown>) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ headers }) }) }) as unknown as ExecutionContext;

describe('InternalKeyGuard (G3)', () => {
  const config = { get: () => 'clave-interna' } as unknown as ConfigService<never, true>;
  const guard = new InternalKeyGuard(config);

  it('deja pasar la petición con la clave interna correcta', () => {
    expect(guard.canActivate(contextWith({ 'x-internal-key': 'clave-interna' }))).toBe(true);
  });

  it.each([
    ['sin cabecera', {}],
    ['con una clave distinta del mismo largo', { 'x-internal-key': 'clave-interNA' }],
    ['con una clave de otro largo', { 'x-internal-key': 'otra' }],
    ['con la cabecera repetida (arreglo)', { 'x-internal-key': ['clave-interna'] }],
  ])('responde 401 %s', (_caso, headers) => {
    expect(() => guard.canActivate(contextWith(headers))).toThrow(UnauthorizedException);
  });
});
