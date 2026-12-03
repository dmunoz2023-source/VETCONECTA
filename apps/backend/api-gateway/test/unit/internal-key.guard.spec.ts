import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { InternalKeyGuard } from '@app/shared/guards/internal-key.guard';

function makeContext(headers: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  } as unknown as ExecutionContext;
}

describe('InternalKeyGuard (X-Internal-Key entre microservicios)', () => {
  const SECRET = 'clave-interna-de-pruebas-0123456789';
  const guard = new InternalKeyGuard();
  let previous: string | undefined;

  beforeEach(() => {
    previous = process.env.INTERNAL_KEY;
    process.env.INTERNAL_KEY = SECRET;
  });

  afterEach(() => {
    if (previous === undefined) delete process.env.INTERNAL_KEY;
    else process.env.INTERNAL_KEY = previous;
  });

  it('deja pasar la petición con la clave correcta', () => {
    expect(guard.canActivate(makeContext({ 'x-internal-key': SECRET }))).toBe(true);
  });

  it('rechaza una clave incorrecta del mismo largo', () => {
    const wrong = 'x'.repeat(SECRET.length);
    expect(() => guard.canActivate(makeContext({ 'x-internal-key': wrong }))).toThrow(
      UnauthorizedException,
    );
  });

  it('rechaza una clave de distinto largo sin lanzar un error interno', () => {
    expect(() => guard.canActivate(makeContext({ 'x-internal-key': 'corta' }))).toThrow(
      UnauthorizedException,
    );
    expect(() =>
      guard.canActivate(makeContext({ 'x-internal-key': SECRET + 'extra' })),
    ).toThrow(UnauthorizedException);
  });

  it('rechaza si falta la cabecera o no es un texto', () => {
    expect(() => guard.canActivate(makeContext({}))).toThrow(UnauthorizedException);
    expect(() => guard.canActivate(makeContext({ 'x-internal-key': [SECRET] }))).toThrow(
      UnauthorizedException,
    );
  });

  it('rechaza todo si INTERNAL_KEY no está configurada, incluso con cabecera vacía', () => {
    delete process.env.INTERNAL_KEY;
    expect(() => guard.canActivate(makeContext({ 'x-internal-key': '' }))).toThrow(
      UnauthorizedException,
    );
    expect(() => guard.canActivate(makeContext({ 'x-internal-key': SECRET }))).toThrow(
      UnauthorizedException,
    );
  });

  it('ya no acepta INTERNAL_API_KEY como alternativa', () => {
    delete process.env.INTERNAL_KEY;
    process.env.INTERNAL_API_KEY = SECRET;
    try {
      expect(() => guard.canActivate(makeContext({ 'x-internal-key': SECRET }))).toThrow(
        UnauthorizedException,
      );
    } finally {
      delete process.env.INTERNAL_API_KEY;
    }
  });
});
