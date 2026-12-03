import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { of, throwError } from 'rxjs';
import { HttpAppointmentsClient } from './appointments.client';
import { HttpVetsLookup } from './vets.lookup';

const config = {
  get: (key: string) =>
    ({ catalogServiceUrl: 'http://catalog', schedulingServiceUrl: 'http://scheduling', internalKey: 'k' })[key],
} as unknown as ConfigService<never, true>;

const httpWith = (get: jest.Mock) => ({ get }) as unknown as HttpService;

describe('HttpVetsLookup (F3)', () => {
  it('arma el nombre completo con nombre y apellido', async () => {
    const get = jest.fn().mockReturnValue(of({ data: { firstName: 'Ana', lastName: 'Pérez' } }));

    const names = await new HttpVetsLookup(httpWith(get), config).findNames(['vet-1']);

    expect(names.get('vet-1')).toBe('Ana Pérez');
    expect(get).toHaveBeenCalledWith(
      'http://catalog/internal/vets/vet-1',
      expect.objectContaining({ headers: { 'X-Internal-Key': 'k' } }),
    );
  });

  it('usa solo el nombre si no hay apellido, y null si no trae ninguno', async () => {
    const get = jest
      .fn()
      .mockReturnValueOnce(of({ data: { firstName: 'Ana' } }))
      .mockReturnValueOnce(of({ data: {} }));

    const names = await new HttpVetsLookup(httpWith(get), config).findNames(['a', 'b']);

    expect(names.get('a')).toBe('Ana');
    expect(names.get('b')).toBeNull();
  });

  it('no lanza si el catálogo falla: deja el nombre en null', async () => {
    const get = jest.fn().mockReturnValue(throwError(() => new Error('ECONNREFUSED')));

    const names = await new HttpVetsLookup(httpWith(get), config).findNames(['vet-1']);

    expect(names.get('vet-1')).toBeNull();
  });

  it('escapa el id en la URL', async () => {
    const get = jest.fn().mockReturnValue(of({ data: {} }));

    await new HttpVetsLookup(httpWith(get), config).findNames(['a/b']);

    expect(get.mock.calls[0][0]).toBe('http://catalog/internal/vets/a%2Fb');
  });
});

describe('HttpAppointmentsClient (F3)', () => {
  it('devuelve las citas de la respuesta y manda la mascota y el rango como parámetros', async () => {
    const get = jest.fn().mockReturnValue(of({ data: { data: [{ id: 'appt-1' }] } }));
    const from = new Date('2026-01-01T00:00:00Z');
    const toExclusive = new Date('2026-02-01T00:00:00Z');

    const result = await new HttpAppointmentsClient(httpWith(get), config).findPastByPet('pet-1', { from, toExclusive });

    expect(result).toEqual([{ id: 'appt-1' }]);
    expect(get).toHaveBeenCalledWith(
      'http://scheduling/internal/appointments',
      expect.objectContaining({
        headers: { 'X-Internal-Key': 'k' },
        params: { petId: 'pet-1', from: from.toISOString(), to: toExclusive.toISOString() },
      }),
    );
  });

  it('omite el rango cuando no se pide', async () => {
    const get = jest.fn().mockReturnValue(of({ data: { data: [] } }));

    await new HttpAppointmentsClient(httpWith(get), config).findPastByPet('pet-1', {});

    expect(get.mock.calls[0][1].params).toEqual({ petId: 'pet-1', from: undefined, to: undefined });
  });

  it('devuelve null (no lanza) si scheduling no responde', async () => {
    const get = jest.fn().mockReturnValue(throwError(() => new Error('timeout')));

    const result = await new HttpAppointmentsClient(httpWith(get), config).findPastByPet('pet-1', {});

    expect(result).toBeNull();
  });
});
