import { ROLES_KEY } from '@app/shared/decorators/roles.decorator';
import { clientIpFrom } from '@app/shared/decorators/auditable.decorator';
import { AuditController } from './audit.controller';

describe('[K4] Auditoría clínica', () => {
  it('solo admin puede consultar y no hay rutas de escritura (BR-9)', () => {
    expect(Reflect.getMetadata(ROLES_KEY, AuditController.prototype.search)).toEqual(['admin']);
    expect(Object.getOwnPropertyNames(AuditController.prototype)).toEqual(['constructor', 'search']);
  });

  it('pasa los filtros y un "to" sin hora incluye todo el día', async () => {
    const repo = { search: jest.fn().mockResolvedValue([[], 0]) };
    const controller = new AuditController(repo as any);

    await expect(
      controller.search({ action: 'CREATE', to: '2026-12-02', page: 2, limit: 10 }),
    ).resolves.toEqual({ data: [], meta: { total: 0, page: 2, limit: 10 } });
    expect(repo.search).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CREATE', to: new Date('2026-12-02T23:59:59.999Z') }),
    );
  });

  it('toma la IP reenviada por el gateway o la del socket', () => {
    expect(clientIpFrom({ headers: { 'x-forwarded-for': '200.1.2.3, 10.0.0.1' } })).toBe('200.1.2.3');
    expect(clientIpFrom({ headers: {}, socket: { remoteAddress: '127.0.0.1' } })).toBe('127.0.0.1');
    expect(clientIpFrom({ headers: {} })).toBeNull();
  });
});
