import { EntityManager, Repository } from 'typeorm';
import { ClinicalEventEntity } from '../entities/clinical-event.entity';
import { TreatmentEntity } from '../entities/treatment.entity';
import { ClinicalEventRepository, NewTreatment } from './clinical-event.repository';

const EVENT_ID = '22222222-2222-4222-8222-222222222222';
const PET_ID = '11111111-1111-4111-8111-111111111111';

describe('ClinicalEventRepository K1 treatments', () => {
  const manager = {
    create: jest.fn((_entity: unknown, value: Record<string, unknown>) => ({
      ...value,
    })),
    findOne: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    query: jest.fn().mockResolvedValue(undefined),
    getRepository: jest.fn(),
  };
  const transaction = jest.fn(
    (callback: (manager: EntityManager) => Promise<unknown>) =>
      callback(manager as unknown as EntityManager),
  );
  const repository = {
    manager: { transaction, getRepository: manager.getRepository },
    findOne: jest.fn(),
  };
  let clinicalEventRepository: ClinicalEventRepository;

  beforeEach(() => {
    jest.resetAllMocks();
    manager.create.mockImplementation((_entity, value) => ({ ...value }));
    manager.query.mockResolvedValue(undefined);
    transaction.mockImplementation(
      (callback: (manager: EntityManager) => Promise<unknown>) =>
        callback(manager as unknown as EntityManager),
    );
    clinicalEventRepository = new ClinicalEventRepository(
      repository as unknown as Repository<ClinicalEventEntity>,
    );
  });

  it('saves treatments linked to the event in the same transaction', async () => {
    manager.save.mockImplementation(async (entity: unknown, value: unknown) => {
      if (entity === ClinicalEventEntity) {
        return { ...(value as Record<string, unknown>), id: EVENT_ID };
      }

      const savedTreatments = (value as Record<string, unknown>[]).map(
        (treatment) => ({ ...treatment, id: 'treatment-1' }),
      );
      return savedTreatments;
    });

    const treatment: NewTreatment = {
      petId: PET_ID,
      medication: 'Medication A',
      dose: '10 mg',
      route: 'oral',
      frequencyHours: 12,
      durationDays: 5,
      startDate: new Date('2026-11-30T12:00:00.000Z'),
      instructions: 'Give with food',
      active: true,
    };

    const result = await clinicalEventRepository.save(
      {
        petId: PET_ID,
        veterinarianId: 'vet-1',
        type: 'consultation',
        date: new Date('2026-11-30T12:00:00.000Z'),
        weightKg: 4.5,
        temperatureC: null,
        reason: null,
        diagnosis: 'Diagnosis',
        notes: 'Clinical notes',
        nextCheckup: null,
      },
      'vet-1',
      undefined,
      [treatment],
    );

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(manager.save).toHaveBeenCalledWith(
      TreatmentEntity,
      [expect.objectContaining({ ...treatment, clinicalEventId: EVENT_ID })],
    );
    expect(result.treatments).toHaveLength(1);
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO clinical.audit_log'),
      expect.any(Array),
    );
  });

  it('deactivates active treatments and saves new ones atomically during event updates', async () => {
    const existingTreatment = {
      id: 'treatment-old',
      clinicalEventId: EVENT_ID,
      petId: PET_ID,
      active: true,
    };
    manager.findOne.mockResolvedValue({
      id: EVENT_ID,
      petId: PET_ID,
      treatments: [existingTreatment],
      vaccinationDetails: null,
    });
    manager.save.mockImplementation(async (entity: unknown, value: unknown) => {
      if (entity === ClinicalEventEntity) {
        return value;
      }
      return (value as Record<string, unknown>[]).map((treatment) => ({
        ...treatment,
        id: 'treatment-new',
      }));
    });
    const treatment: NewTreatment = {
      petId: PET_ID,
      medication: 'Medication B',
      dose: '5 mg',
      route: 'oral',
      frequencyHours: 8,
      durationDays: 3,
      startDate: new Date('2026-11-30T12:00:00.000Z'),
      instructions: null,
      active: true,
    };

    const result = await clinicalEventRepository.update(
      EVENT_ID,
      {
        petId: PET_ID,
        type: 'consultation',
        date: new Date('2026-11-30T12:00:00.000Z'),
        weightKg: 4.5,
        temperatureC: null,
        reason: null,
        diagnosis: 'Diagnosis',
        notes: 'Clinical notes',
        nextCheckup: null,
      },
      'vet-1',
      undefined,
      [treatment],
    );

    expect(manager.remove).not.toHaveBeenCalled();
    expect(manager.update).toHaveBeenCalledWith(
      TreatmentEntity,
      { clinicalEventId: EVENT_ID, active: true },
      { active: false },
    );
    expect(manager.save).toHaveBeenCalledWith(TreatmentEntity, [
      expect.objectContaining({ ...treatment, clinicalEventId: EVENT_ID }),
    ]);
    expect(result?.treatments).toEqual([
      expect.objectContaining({
        ...treatment,
        clinicalEventId: EVENT_ID,
        id: 'treatment-new',
      }),
    ]);
  });

  it('deactivates active treatments atomically without deleting when the update sends an empty list', async () => {
    const existingTreatment = {
      id: 'treatment-old',
      clinicalEventId: EVENT_ID,
      petId: PET_ID,
      active: true,
    };
    manager.findOne.mockResolvedValue({
      id: EVENT_ID,
      petId: PET_ID,
      treatments: [existingTreatment],
      vaccinationDetails: null,
    });
    manager.save.mockImplementation(async (entity: unknown, value: unknown) => {
      if (entity === ClinicalEventEntity) {
        return value;
      }
      return value;
    });

    const result = await clinicalEventRepository.update(
      EVENT_ID,
      {
        petId: PET_ID,
        type: 'consultation',
        date: new Date('2026-11-30T12:00:00.000Z'),
        weightKg: 4.5,
        temperatureC: null,
        reason: null,
        diagnosis: 'Diagnosis',
        notes: 'Clinical notes',
        nextCheckup: null,
      },
      'vet-1',
      undefined,
      [],
    );

    expect(manager.remove).not.toHaveBeenCalled();
    expect(manager.update).toHaveBeenCalledWith(
      TreatmentEntity,
      { clinicalEventId: EVENT_ID, active: true },
      { active: false },
    );
    expect(result?.treatments).toEqual([]);
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it('skips deactivation when existing treatments are already inactive during event updates', async () => {
    const inactiveTreatment = {
      id: 'treatment-inactive',
      clinicalEventId: EVENT_ID,
      petId: PET_ID,
      active: false,
    };
    manager.findOne.mockResolvedValue({
      id: EVENT_ID,
      petId: PET_ID,
      treatments: [inactiveTreatment],
      vaccinationDetails: null,
    });
    manager.save.mockImplementation(async (entity: unknown, value: unknown) => {
      if (entity === ClinicalEventEntity) {
        return value;
      }
      return (value as Record<string, unknown>[]).map((treatment) => ({
        ...treatment,
        id: 'treatment-new',
      }));
    });
    const treatment: NewTreatment = {
      petId: PET_ID,
      medication: 'Medication C',
      dose: '2 ml',
      route: 'oral',
      frequencyHours: 24,
      durationDays: 7,
      startDate: new Date('2026-11-30T12:00:00.000Z'),
      instructions: null,
      active: true,
    };

    const result = await clinicalEventRepository.update(
      EVENT_ID,
      {
        petId: PET_ID,
        type: 'consultation',
        date: new Date('2026-11-30T12:00:00.000Z'),
        weightKg: 4.5,
        temperatureC: null,
        reason: null,
        diagnosis: 'Diagnosis',
        notes: 'Clinical notes',
        nextCheckup: null,
      },
      'vet-1',
      undefined,
      [treatment],
    );

    expect(manager.remove).not.toHaveBeenCalled();
    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.save).toHaveBeenCalledWith(TreatmentEntity, [
      expect.objectContaining({ ...treatment, clinicalEventId: EVENT_ID }),
    ]);
    expect(result?.treatments).toHaveLength(1);
  });

  it('filters treatments outside their active date window unless history was requested', async () => {
    const queryBuilder = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    };
    manager.getRepository.mockReturnValue({
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    });

    await clinicalEventRepository.findTreatmentsByPetId(PET_ID, false);

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'treatment.active = :active',
      { active: true },
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'treatment.startDate <= CURRENT_TIMESTAMP',
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      "CURRENT_TIMESTAMP < treatment.startDate + (treatment.durationDays * INTERVAL '1 day')",
    );
    expect(queryBuilder.orderBy).toHaveBeenCalledWith(
      'treatment.startDate',
      'DESC',
      'NULLS LAST',
    );

    queryBuilder.andWhere.mockClear();
    await clinicalEventRepository.findTreatmentsByPetId(PET_ID, true);

    expect(queryBuilder.andWhere).not.toHaveBeenCalled();
  });
});
