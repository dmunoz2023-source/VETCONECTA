import {
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthInternalClient } from './auth-internal.client';

describe('AuthInternalClient [K3]', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = jest.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.clearAllMocks();
  });

  function makeClient(internalKey = 'internal-secret') {
    const config = {
      get: jest.fn((key: string) => {
        if (key === 'authServiceUrl') return 'http://localhost:3001/';
        if (key === 'internalKey') return internalKey;
        return undefined;
      }),
    };
    return new AuthInternalClient(config as any);
  }

  it('envía PATCH /internal/auth/users/:userId/email con X-Internal-Key', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      json: jest.fn().mockResolvedValue({ id: 'u1', email: 'nuevo@vetconecta.cl' }),
    });

    const client = makeClient();
    await client.updateUserEmail('u1', 'nuevo@vetconecta.cl');

    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:3001/internal/auth/users/u1/email',
      expect.objectContaining({
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Key': 'internal-secret',
        },
        body: JSON.stringify({ email: 'nuevo@vetconecta.cl' }),
      }),
    );
  });

  it('mapea 409 ConflictException al actualizar correo duplicado', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 409,
      json: jest.fn().mockResolvedValue({ message: 'Correo ya registrado' }),
    });

    const client = makeClient();
    await expect(client.updateUserEmail('u1', 'dup@vetconecta.cl')).rejects.toThrow(
      ConflictException,
    );
  });

  it('envía PUT /internal/auth/users/:userId/password y mapea 401/404/503', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({ message: 'Contraseña actualizada correctamente' }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: jest.fn().mockResolvedValue({ message: 'La contraseña actual es incorrecta' }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: jest.fn().mockResolvedValue({ message: 'Usuario no encontrado' }),
      })
      .mockRejectedValueOnce(new Error('connect ECONNREFUSED'));

    const client = makeClient();

    await expect(client.changeUserPassword('u1', 'old123', 'new1234')).resolves.toEqual({
      message: 'Contraseña actualizada correctamente',
    });
    await expect(client.changeUserPassword('u1', 'wrong', 'new1234')).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(client.changeUserPassword('u1', 'old123', 'new1234')).rejects.toThrow(
      NotFoundException,
    );
    await expect(client.changeUserPassword('u1', 'old123', 'new1234')).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('lanza 503 ServiceUnavailableException si falta INTERNAL_KEY', async () => {
    const prevKey = process.env.INTERNAL_KEY;
    const prevApiKey = process.env.INTERNAL_API_KEY;
    delete process.env.INTERNAL_KEY;
    delete process.env.INTERNAL_API_KEY;

    const client = makeClient('');
    await expect(client.changeUserPassword('u1', 'old123', 'new1234')).rejects.toThrow(
      ServiceUnavailableException,
    );

    process.env.INTERNAL_KEY = prevKey;
    process.env.INTERNAL_API_KEY = prevApiKey;
  });
});
