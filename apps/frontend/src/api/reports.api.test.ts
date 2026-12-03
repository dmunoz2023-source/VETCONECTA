import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchRatingSummary } from './reports.api';
import { api } from './http/client';

const filters = { from: '', to: '', vetUserId: 'vet-1' };

describe('fetchRatingSummary [L2]', () => {
  afterEach(() => vi.restoreAllMocks());

  it('comparte la petición en curso y vuelve a pedir cuando termina', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { average: 4, total: 1 } });

    await Promise.all([fetchRatingSummary(filters), fetchRatingSummary(filters)]);
    expect(get).toHaveBeenCalledTimes(1);

    await fetchRatingSummary(filters);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('después de un error se puede reintentar', async () => {
    const get = vi.spyOn(api, 'get').mockRejectedValueOnce(new Error('caído'));
    get.mockResolvedValue({ data: { average: null, total: 0 } });

    await expect(fetchRatingSummary(filters)).rejects.toThrow('caído');
    await expect(fetchRatingSummary(filters)).resolves.toEqual({ average: null, total: 0 });
  });
});
