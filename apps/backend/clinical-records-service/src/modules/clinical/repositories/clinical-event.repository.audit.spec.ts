import { Repository } from 'typeorm';
import { ClinicalEventEntity } from '../entities/clinical-event.entity';
import { VaccinationDetailsEntity } from '../entities/vaccination-details.entity';
import { ClinicalEventRepository } from './clinical-event.repository';

const EVENT = {
  petId: 'pet-1',
  veterinarianId: 'vet-1',
  type: 'consultation',
  date: new Date('2026-11-20T15:00:00Z'),
  weightKg: 12.5,
  temperatureC: null,
  reason: 'Control',
  diagnosis: null,
  notes: null,
  nextCheckup: null,
} as never;

const VACCINE = { vaccine: 'Rabia', batch: 'L-1', boosterDate: '2027-11-20' } as never;

/** Gestor transaccional falso: save/create devuelven lo recibido más un id; query registra la auditoría. */
function build() {
  const manager = {
    create: jest.fn((_entity, value) => ({ ...value })),
    save: jest.fn((_entity, value) => Promise.resolve({ id: 'event-1', ...value })),
    findOne: jest.fn(),
    remove: jest.fn().mockResolvedValue(undefined),
    query: jest.fn().mockResolvedValue(undefined),
  };
  const repository = {
    manager: { transaction: jest.fn((work) => work(manager)) },
    findOne: jest.fn(),
    find: jest.fn(),
    findAndCount: jest.fn(),
  };
  return {
    repo: new ClinicalEventRepository(repository as unknown as Repository<ClinicalEventEntity>),
    manager,
    repository,
  };
}

const auditArgs = (manager: ReturnType<typeof build>['manager']) => manager.query.mock.calls[0][1] as unknown[];

describe('ClinicalEventRepository: guardado y auditoría (F2, K1, K4)', () => {
  describe('save', () => {
    it('crea el evento y deja una entrada CREATE en clinical.audit_log, en la misma transacción', async () => {
      const { repo, manager, repository } = build();

      const event = await repo.save(EVENT, 'vet-1');

      expect(repository.manager.transaction).toHaveBeenCalledTimes(1);
      expect(event.id).toBe('event-1');
      expect(manager.query).toHaveBeenCalledTimes(1);
      expect(manager.query.mock.calls[0][0]).toContain('INSERT INTO clinical.audit_log');
      const [actor, action, entity, entityId, json] = auditArgs(manager) as string[];
      expect([actor, action, entity, entityId]).toEqual(['vet-1', 'CREATE', 'clinical_event', 'event-1']);
      expect(JSON.parse(json).vaccinationDetails).toBeNull();
    });

    it('con una vacuna guarda su detalle asociado al evento y lo incluye en la auditoría', async () => {
      const { repo, manager } = build();

      const event = await repo.save(EVENT, 'vet-1', VACCINE);

      expect(manager.save).toHaveBeenCalledWith(VaccinationDetailsEntity, expect.objectContaining({ vaccine: 'Rabia' }));
      expect(event.vaccinationDetails).toMatchObject({ vaccine: 'Rabia', batch: 'L-1' });
      const json = JSON.parse((auditArgs(manager) as string[])[4]);
      expect(json.vaccinationDetails).toEqual({ vaccine: 'Rabia', batch: 'L-1', boosterDate: '2027-11-20' });
    });
  });

  describe('update', () => {
    it('devuelve null y no audita si el evento no existe', async () => {
      const { repo, manager } = build();
      manager.findOne.mockResolvedValue(null);

      await expect(repo.update('event-x', EVENT, 'vet-1')).resolves.toBeNull();
      expect(manager.query).not.toHaveBeenCalled();
    });

    it('actualiza los campos y deja una entrada UPDATE', async () => {
      const { repo, manager } = build();
      manager.findOne.mockResolvedValue({ id: 'event-1', reason: 'Antiguo', vaccinationDetails: null });

      const updated = await repo.update('event-1', EVENT, 'vet-2');

      expect(updated).toMatchObject({ id: 'event-1', reason: 'Control' });
      expect((auditArgs(manager) as string[]).slice(0, 4)).toEqual(['vet-2', 'UPDATE', 'clinical_event', 'event-1']);
    });

    it('si ya tenía vacuna y llega una nueva, modifica el detalle existente', async () => {
      const { repo, manager } = build();
      const existing = { vaccine: 'Antigua', batch: 'L-0', boosterDate: '2026-01-01' };
      manager.findOne.mockResolvedValue({ id: 'event-1', vaccinationDetails: existing });

      const updated = await repo.update('event-1', EVENT, 'vet-1', VACCINE);

      expect(updated?.vaccinationDetails).toMatchObject({ vaccine: 'Rabia', batch: 'L-1' });
      expect(manager.remove).not.toHaveBeenCalled();
    });

    it('si no tenía vacuna y llega una, la crea ligada al evento', async () => {
      const { repo, manager } = build();
      manager.findOne.mockResolvedValue({ id: 'event-1', vaccinationDetails: null });

      const updated = await repo.update('event-1', EVENT, 'vet-1', VACCINE);

      expect(manager.create).toHaveBeenCalledWith(
        VaccinationDetailsEntity,
        expect.objectContaining({ vaccine: 'Rabia', clinicalEvent: expect.any(Object) }),
      );
      expect(updated?.vaccinationDetails).toMatchObject({ vaccine: 'Rabia' });
    });

    it('si tenía vacuna y el evento ya no la trae, elimina el detalle', async () => {
      const { repo, manager } = build();
      const existing = { vaccine: 'Rabia', batch: 'L-1', boosterDate: '2027-11-20' };
      manager.findOne.mockResolvedValue({ id: 'event-1', vaccinationDetails: existing });

      const updated = await repo.update('event-1', EVENT, 'vet-1');

      expect(manager.remove).toHaveBeenCalledWith(VaccinationDetailsEntity, existing);
      expect(updated?.vaccinationDetails).toBeNull();
    });
  });

  describe('consultas', () => {
    it('findById carga el detalle de vacuna y la pauta de tratamiento (K1)', async () => {
      const { repo, repository } = build();
      repository.findOne.mockResolvedValue({ id: 'event-1' });

      await expect(repo.findById('event-1')).resolves.toEqual({ id: 'event-1' });
      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id: 'event-1' },
        relations: { vaccinationDetails: true, treatments: true },
      });
    });

    it('findByPetId ordena del más reciente al más antiguo', async () => {
      const { repo, repository } = build();
      repository.find.mockResolvedValue([]);

      await repo.findByPetId('pet-1');

      expect(repository.find).toHaveBeenCalledWith(expect.objectContaining({ where: { petId: 'pet-1' }, order: { date: 'DESC' } }));
    });

    it('findHistoryByPetId pagina con skip y take y devuelve el total (M2)', async () => {
      const { repo, repository } = build();
      repository.findAndCount.mockResolvedValue([[], 0]);

      await repo.findHistoryByPetId('pet-1', 3, 20);

      expect(repository.findAndCount).toHaveBeenCalledWith(expect.objectContaining({ skip: 40, take: 20, order: { date: 'DESC' } }));
    });
  });
});
