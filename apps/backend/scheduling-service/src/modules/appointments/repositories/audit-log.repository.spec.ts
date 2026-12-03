import { EntityManager, Repository } from 'typeorm';
import { AuditLog } from '../entities/audit-log.entity';
import { AuditLogRepository } from './audit-log.repository';

/** Gestor falso: getRepository(AuditLog) devuelve create/save que dejan rastro de lo guardado. */
function fakeManager() {
  const logs = {
    create: jest.fn((value) => ({ ...value, id: 'log-1' })),
    save: jest.fn((value) => Promise.resolve(value)),
  };
  const manager = { getRepository: jest.fn().mockReturnValue(logs) };
  return { manager: manager as unknown as EntityManager, logs, getRepository: manager.getRepository };
}

describe('AuditLogRepository (G2, K4)', () => {
  const entry = {
    actorUserId: 'user-1',
    actorRole: 'reception',
    ip: '127.0.0.1',
    action: 'APPOINTMENT_CREATED',
    entityId: 'appt-1',
    data: { slot: 's-1' },
  };

  it('guarda la entrada con el gestor de la transacción en curso, para que se confirme o revierta con el cambio', async () => {
    const { manager, logs, getRepository } = fakeManager();
    const repo = new AuditLogRepository({ manager: fakeManager().manager } as unknown as Repository<AuditLog>);

    const saved = await repo.record(entry, manager);

    expect(getRepository).toHaveBeenCalledWith(AuditLog);
    expect(logs.create).toHaveBeenCalledWith({
      ...entry,
      entity: 'appointment',
      ip: '127.0.0.1',
      data: { slot: 's-1' },
    });
    expect(saved).toMatchObject({ actorUserId: 'user-1', action: 'APPOINTMENT_CREATED', entityId: 'appt-1' });
  });

  it('guarda `data` e `ip` como null cuando la entrada no los trae', async () => {
    const { manager, logs } = fakeManager();
    const repo = new AuditLogRepository({ manager } as unknown as Repository<AuditLog>);

    await repo.record({ actorUserId: 'user-1', actorRole: 'owner', action: 'APPOINTMENT_CANCELLED', entityId: 'appt-1' });

    expect(logs.create).toHaveBeenCalledWith(expect.objectContaining({ entity: 'appointment', ip: null, data: null }));
  });

  it('sin gestor propio usa el del repositorio inyectado', async () => {
    const own = fakeManager();
    const repo = new AuditLogRepository({ manager: own.manager } as unknown as Repository<AuditLog>);

    await repo.record(entry);

    expect(own.getRepository).toHaveBeenCalledWith(AuditLog);
    expect(own.logs.save).toHaveBeenCalledTimes(1);
  });
});
