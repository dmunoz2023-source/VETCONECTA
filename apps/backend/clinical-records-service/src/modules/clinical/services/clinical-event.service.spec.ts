import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { ClientsPetsClient } from '../clients/clients-pets.client';
import { NotificationsClient } from '../clients/notifications.client';
import {
  ClinicalEventType,
  CreateClinicalEventDto,
  UpdateClinicalEventDto,
} from '../dto/create-clinical-event.dto';
import { ClinicalEventRepository } from '../repositories/clinical-event.repository';
import { ClinicalEventService } from './clinical-event.service';

describe('ClinicalEventService K1 treatment regimens', () => {
  const PET_ID = '11111111-1111-4111-8111-111111111111';
  const EVENT_ID = '22222222-2222-4222-8222-222222222222';
  const vet: JwtPayload = {
    sub: 'vet-1',
    email: 'vet@vet.cl',
    role: 'vet',
  };
  const owner: JwtPayload = {
    sub: 'owner-1',
    email: 'owner@vet.cl',
    role: 'owner',
  };
  const admin: JwtPayload = {
    sub: 'admin-1',
    email: 'admin@vet.cl',
    role: 'admin',
  };

  const treatment = {
    medication: 'Medication A',
    dose: '10 mg',
    route: 'oral',
    frequencyHours: 12,
    startDate: '2026-11-30T12:00:00.000Z',
    durationDays: 5,
    instructions: 'Give with food',
  };

  function clinicalEventDto(
    overrides: Partial<CreateClinicalEventDto> = {},
  ): CreateClinicalEventDto {
    return {
      petId: PET_ID,
      type: ClinicalEventType.CONSULTATION,
      date: '2026-11-30T12:00:00.000Z',
      weightKg: 4.5,
      notes: 'Clinical notes',
      diagnosis: 'Diagnosis',
      nextCheckup: '2026-12-10',
      ...overrides,
    };
  }

  const repository = {
    findById: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    findTreatmentsByPetId: jest.fn(),
  };
  const clientsPetsClient = {
    assertPetExists: jest.fn(),
    assertPetOwnership: jest.fn(),
    getPetOwnerId: jest.fn(),
  };
  const notificationsClient = { create: jest.fn() };
  let service: ClinicalEventService;

  beforeEach(() => {
    jest.resetAllMocks();
    notificationsClient.create.mockResolvedValue(undefined);
    service = new ClinicalEventService(
      repository as unknown as ClinicalEventRepository,
      clientsPetsClient as unknown as ClientsPetsClient,
      notificationsClient as unknown as NotificationsClient,
    );
  });

  it('creates a vaccine reminder for the pet owner', async () => {
    repository.save.mockResolvedValue({ id: EVENT_ID });
    clientsPetsClient.getPetOwnerId.mockResolvedValue(owner.sub);

    await service.create(
      clinicalEventDto({
        type: ClinicalEventType.VACCINE,
        vaccineName: 'Rabies',
        batch: 'R-1',
        boosterDate: '2027-11-30',
        diagnosis: undefined,
        nextCheckup: undefined,
      }),
      vet.sub,
    );

    expect(notificationsClient.create).toHaveBeenCalledWith({
      userId: owner.sub,
      petId: PET_ID,
      title: 'Próxima dosis de Rabies',
      body: 'La próxima dosis de Rabies está programada para el 2027-11-30.',
    });
  });

  it('saves multiple treatments with the event and English API field names', async () => {
    repository.save.mockResolvedValue({ id: EVENT_ID });
    const secondTreatment = { ...treatment, medication: 'Medication B' };

    await service.create(
      clinicalEventDto({ treatments: [treatment, secondTreatment] }),
      vet.sub,
    );

    expect(clientsPetsClient.assertPetExists).toHaveBeenCalledWith(PET_ID);
    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({ petId: PET_ID, veterinarianId: vet.sub }),
      vet.sub,
      undefined,
      [
        expect.objectContaining({
          petId: PET_ID,
          medication: treatment.medication,
          dose: treatment.dose,
          route: treatment.route,
          frequencyHours: 12,
          durationDays: 5,
          startDate: new Date(treatment.startDate),
          instructions: treatment.instructions,
          active: true,
        }),
        expect.objectContaining({
          petId: PET_ID,
          medication: secondTreatment.medication,
          dose: secondTreatment.dose,
          route: secondTreatment.route,
          frequencyHours: secondTreatment.frequencyHours,
          durationDays: secondTreatment.durationDays,
          startDate: new Date(secondTreatment.startDate),
          instructions: secondTreatment.instructions,
          active: true,
        }),
      ],
      { role: 'vet', ip: null },
    );
  });

  it('creates an event without treatments when none are provided', async () => {
    repository.save.mockResolvedValue({ id: EVENT_ID });

    await service.create(clinicalEventDto(), vet.sub);

    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({ petId: PET_ID, veterinarianId: vet.sub }),
      vet.sub,
      undefined,
      [],
      { role: 'vet', ip: null },
    );
  });

  it('lets a veterinarian clear the event treatment list with an empty list', async () => {
    repository.findById.mockResolvedValue({
      id: EVENT_ID,
      petId: PET_ID,
      veterinarianId: vet.sub,
    });
    repository.update.mockResolvedValue({ id: EVENT_ID, treatments: [] });

    await service.update(
      EVENT_ID,
      clinicalEventDto({ treatments: [] }) as UpdateClinicalEventDto,
      vet,
    );

    expect(repository.update).toHaveBeenCalledWith(
      EVENT_ID,
      expect.objectContaining({ petId: PET_ID }),
      vet.sub,
      undefined,
      [],
      { role: 'vet', ip: null },
    );
  });

  it('lets a veterinarian replace the event treatment list with multiple treatments', async () => {
    repository.findById.mockResolvedValue({
      id: EVENT_ID,
      petId: PET_ID,
      veterinarianId: vet.sub,
    });
    repository.update.mockResolvedValue({ id: EVENT_ID });
    const secondTreatment = { ...treatment, medication: 'Medication B' };

    await service.update(
      EVENT_ID,
      clinicalEventDto({
        treatments: [treatment, secondTreatment],
      }) as UpdateClinicalEventDto,
      vet,
    );

    expect(repository.update).toHaveBeenCalledWith(
      EVENT_ID,
      expect.objectContaining({ petId: PET_ID }),
      vet.sub,
      undefined,
      expect.arrayContaining([
        expect.objectContaining({ medication: treatment.medication }),
        expect.objectContaining({ medication: secondTreatment.medication }),
      ]),
      { role: 'vet', ip: null },
    );
  });

  it('does not let an administrator define treatments while editing an event', async () => {
    await expect(
      service.update(
        EVENT_ID,
        clinicalEventDto({ treatments: [treatment] }) as UpdateClinicalEventDto,
        admin,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(repository.findById).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('does not let an owner define treatments while editing an event', async () => {
    await expect(
      service.update(
        EVENT_ID,
        clinicalEventDto({ treatments: [treatment] }) as UpdateClinicalEventDto,
        owner,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(repository.findById).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('checks ownership for owners and selects active or historical treatments', async () => {
    repository.findTreatmentsByPetId.mockResolvedValue([]);

    await service.findTreatmentsByPetId(PET_ID, owner, false);
    await service.findTreatmentsByPetId(PET_ID, owner, true);

    expect(clientsPetsClient.assertPetOwnership).toHaveBeenCalledTimes(2);
    expect(clientsPetsClient.assertPetOwnership).toHaveBeenNthCalledWith(
      1,
      PET_ID,
      owner.sub,
    );
    expect(repository.findTreatmentsByPetId).toHaveBeenNthCalledWith(
      1,
      PET_ID,
      false,
    );
    expect(repository.findTreatmentsByPetId).toHaveBeenNthCalledWith(
      2,
      PET_ID,
      true,
    );
  });

  it("blocks an owner from querying another owner's treatments", async () => {
    clientsPetsClient.assertPetOwnership.mockRejectedValue(
      new ForbiddenException(),
    );

    await expect(
      service.findTreatmentsByPetId(PET_ID, owner, false),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(repository.findTreatmentsByPetId).not.toHaveBeenCalled();
  });

  it('preserves existing treatments when an event update omits treatments', async () => {
    repository.findById.mockResolvedValue({
      id: EVENT_ID,
      petId: PET_ID,
      veterinarianId: vet.sub,
    });
    repository.update.mockResolvedValue({ id: EVENT_ID });

    await service.update(
      EVENT_ID,
      clinicalEventDto() as UpdateClinicalEventDto,
      vet,
    );

    expect(repository.update).toHaveBeenCalledWith(
      EVENT_ID,
      expect.any(Object),
      vet.sub,
      undefined,
      undefined,
      { role: 'vet', ip: null },
    );
  });
});

const PET_ID = '11111111-1111-4111-8111-111111111111';
const VET_ID = '55555555-5555-4555-8555-555555555551';
const OTHER_VET_ID = '55555555-5555-4555-8555-555555555552';
const OWNER_ID = '33333333-3333-4333-8333-333333333331';

const owner: JwtPayload = {
  sub: OWNER_ID,
  email: 'o@vet.cl',
  role: 'owner',
  clientId: 'c1',
};
const vet: JwtPayload = { sub: VET_ID, email: 'v@vet.cl', role: 'vet' };
const otherVet: JwtPayload = {
  sub: OTHER_VET_ID,
  email: 'v2@vet.cl',
  role: 'vet',
};
const admin: JwtPayload = { sub: 'adm-1', email: 'a@vet.cl', role: 'admin' };
const reception: JwtPayload = { sub: 'r1', email: 'r@vet.cl', role: 'reception' };

const consultation = (
  over: Partial<CreateClinicalEventDto> = {},
): CreateClinicalEventDto =>
  ({
    petId: PET_ID,
    type: ClinicalEventType.CONSULTATION,
    date: '2026-11-01T10:00:00.000Z',
    weightKg: 12.5,
    notes: 'Control general sin novedades',
    diagnosis: 'Sano',
    nextCheckup: '2026-12-01',
    ...over,
  }) as CreateClinicalEventDto;

const vaccine = (
  over: Partial<CreateClinicalEventDto> = {},
): CreateClinicalEventDto =>
  ({
    petId: PET_ID,
    type: ClinicalEventType.VACCINE,
    date: '2026-11-01T10:00:00.000Z',
    weightKg: 10,
    notes: 'Sin reacciones',
    vaccineName: 'Rabia',
    batch: 'L-123',
    boosterDate: '2027-11-01',
    ...over,
  }) as CreateClinicalEventDto;

describe('ClinicalEventService [F2]', () => {
  const repo = {
    save: jest.fn(),
    findById: jest.fn(),
    update: jest.fn(),
    findByPetId: jest.fn(),
    findHistoryByPetId: jest.fn(),
  };
  const petsClient = {
    assertPetExists: jest.fn(),
    assertPetOwnership: jest.fn(),
    getPetOwnerId: jest.fn(),
  };
  const notificationsClient = { create: jest.fn() };
  let service: ClinicalEventService;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers({ now: new Date('2026-11-09T12:00:00Z'), doNotFake: ['nextTick'] });
    petsClient.assertPetExists.mockResolvedValue(undefined);
    petsClient.assertPetOwnership.mockResolvedValue(undefined);
    petsClient.getPetOwnerId.mockResolvedValue('owner-user-1');
    notificationsClient.create.mockResolvedValue(undefined);
    repo.save.mockImplementation(async (data, actor, vaccination) => ({ id: 'e1', ...data, vaccination }));
    service = new ClinicalEventService(
      repo as unknown as ClinicalEventRepository,
      petsClient as unknown as ClientsPetsClient,
      notificationsClient as unknown as NotificationsClient,
    );
  });

  afterEach(() => jest.useRealTimers());

  describe('create', () => {
    it('consulta: verifica la mascota, toma el veterinario del JWT y guarda sin datos de vacuna', async () => {
      const result = await service.create(consultation({ temperatureC: 38.5, reason: 'Chequeo' }), VET_ID);

      expect(petsClient.assertPetExists).toHaveBeenCalledWith(PET_ID);
      expect(repo.save).toHaveBeenCalledWith(
        {
          petId: PET_ID,
          type: ClinicalEventType.CONSULTATION,
          date: new Date('2026-11-01T10:00:00.000Z'),
          weightKg: 12.5,
          temperatureC: 38.5,
          reason: 'Chequeo',
          diagnosis: 'Sano',
          notes: 'Control general sin novedades',
          nextCheckup: '2026-12-01',
          veterinarianId: VET_ID,
        },
        VET_ID,
        undefined,
        [],
        { role: 'vet', ip: null },
      );
      expect(result.veterinarianId).toBe(VET_ID);
    });

    it('guarda null en temperatura y motivo cuando no vienen', async () => {
      await service.create(consultation(), VET_ID);

      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({ temperatureC: null, reason: null }),
        VET_ID,
        undefined,
        [],
        { role: 'vet', ip: null },
      );
    });

    it('vacuna: guarda el evento junto con nombre, lote y fecha de refuerzo', async () => {
      await service.create(vaccine(), VET_ID);

      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          type: ClinicalEventType.VACCINE,
          diagnosis: null,
          nextCheckup: null,
          veterinarianId: VET_ID,
        }),
        VET_ID,
        { vaccine: 'Rabia', batch: 'L-123', boosterDate: '2027-11-01' },
        [],
        { role: 'vet', ip: null },
      );
    });

    it('vacuna con cliente sin cuenta móvil (userId = null): guarda la vacuna y omite el aviso', async () => {
      petsClient.getPetOwnerId.mockResolvedValue(null);

      await expect(service.create(vaccine(), VET_ID)).resolves.toBeDefined();

      expect(repo.save).toHaveBeenCalledTimes(1);
      expect(notificationsClient.create).not.toHaveBeenCalled();
    });

    it('mascota inexistente -> 404 y no se guarda nada', async () => {
      petsClient.assertPetExists.mockRejectedValue(new NotFoundException());

      await expect(service.create(consultation(), VET_ID)).rejects.toThrow(NotFoundException);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('rechaza una fecha futura con 400 y no guarda', async () => {
      await expect(service.create(consultation({ date: '2026-11-10T12:00:00Z' }), VET_ID)).rejects.toThrow(
        BadRequestException,
      );
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('acepta un evento de hoy (no es futuro)', async () => {
      await expect(service.create(consultation({ date: '2026-11-09T11:59:00Z' }), VET_ID)).resolves.toBeDefined();
    });

    it.each([
      ['sin nombre de vacuna', { vaccineName: undefined }],
      ['sin lote', { batch: undefined }],
      ['sin fecha de proxima dosis', { boosterDate: undefined }],
      ['con diagnostico', { diagnosis: 'Sano' }],
      ['con proximo control', { nextCheckup: '2026-12-01' }],
    ])('vacuna %s -> 400', async (_case, change) => {
      await expect(service.create(vaccine(change as any), VET_ID)).rejects.toThrow(BadRequestException);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it.each([
      ['sin diagnostico', { diagnosis: undefined }],
      ['sin proximo control', { nextCheckup: undefined }],
      ['con nombre de vacuna', { vaccineName: 'Rabia' }],
      ['con lote', { batch: 'L-1' }],
      ['con fecha de proxima dosis', { boosterDate: '2027-01-01' }],
    ])('consulta %s -> 400', async (_case, change) => {
      await expect(service.create(consultation(change as any), VET_ID)).rejects.toThrow(BadRequestException);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('tambien valida las reglas de un control (no solo de consulta)', async () => {
      await expect(
        service.create(consultation({ type: ClinicalEventType.CHECKUP, diagnosis: undefined }), VET_ID),
      ).rejects.toThrow(BadRequestException);
    });

    it('propaga el error si el repositorio falla', async () => {
      repo.save.mockRejectedValue(new Error('db caida'));
      await expect(service.create(consultation(), VET_ID)).rejects.toThrow('db caida');
    });
  });

  describe('update', () => {
    const existing = (over: object = {}) => ({ id: 'e1', petId: PET_ID, veterinarianId: VET_ID, ...over });

    it('el veterinario autor edita su evento', async () => {
      repo.findById.mockResolvedValue(existing());
      repo.update.mockResolvedValue({ id: 'e1', notes: 'editado' });

      const result = await service.update('e1', consultation({ notes: 'editado' }), vet);

      expect(repo.update).toHaveBeenCalledWith(
        'e1',
        expect.objectContaining({ petId: PET_ID, notes: 'editado' }),
        VET_ID,
        undefined,
        undefined,
        { role: 'vet', ip: null },
      );
      expect(result).toEqual({ id: 'e1', notes: 'editado' });
    });

    it('un administrador puede editar el evento de otro veterinario', async () => {
      repo.findById.mockResolvedValue(existing());
      repo.update.mockResolvedValue({ id: 'e1' });

      await expect(service.update('e1', consultation(), admin)).resolves.toEqual({ id: 'e1' });
      // [K4] La auditoría registra el rol real de quien edita.
      expect(repo.update).toHaveBeenCalledWith(
        'e1',
        expect.any(Object),
        'adm-1',
        undefined,
        undefined,
        { role: 'admin', ip: null },
      );
    });

    it('editar una vacuna envia los datos de vacuna al repositorio', async () => {
      repo.findById.mockResolvedValue(existing());
      repo.update.mockResolvedValue({ id: 'e1' });

      await service.update('e1', vaccine(), vet, '10.0.0.7');

      expect(repo.update).toHaveBeenCalledWith(
        'e1',
        expect.any(Object),
        VET_ID,
        {
          vaccine: 'Rabia',
          batch: 'L-123',
          boosterDate: '2027-11-01',
        },
        undefined,
        { role: 'vet', ip: '10.0.0.7' },
      );
    });

    it('evento inexistente -> 404', async () => {
      repo.findById.mockResolvedValue(null);
      await expect(service.update('x', consultation(), vet)).rejects.toThrow(NotFoundException);
    });

    it('otro veterinario (no autor ni admin) -> 403 y no se modifica', async () => {
      repo.findById.mockResolvedValue(existing());

      await expect(service.update('e1', consultation(), otherVet)).rejects.toThrow(ForbiddenException);
      expect(repo.update).not.toHaveBeenCalled();
    });

    it('no permite cambiar la mascota del evento -> 400', async () => {
      repo.findById.mockResolvedValue(existing({ petId: 'otra-mascota' }));

      await expect(service.update('e1', consultation(), vet)).rejects.toThrow(BadRequestException);
      expect(repo.update).not.toHaveBeenCalled();
    });

    it('aplica las mismas validaciones que al crear (fecha futura -> 400)', async () => {
      repo.findById.mockResolvedValue(existing());

      await expect(service.update('e1', consultation({ date: '2026-11-10T12:00:00Z' }), vet)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('si el repositorio no encuentra el evento al actualizar -> 404', async () => {
      repo.findById.mockResolvedValue(existing());
      repo.update.mockResolvedValue(null);

      await expect(service.update('e1', consultation(), vet)).rejects.toThrow(NotFoundException);
    });
  });

  describe('findByPetId (carnet)', () => {
    it.each([
      ['veterinario', vet],
      ['recepcion', reception],
      ['administrador', admin],
    ])('%s ve el carnet sin verificar propiedad', async (_role, user) => {
      repo.findByPetId.mockResolvedValue([{ id: 'e1' }]);

      await expect(service.findByPetId(PET_ID, user)).resolves.toEqual([{ id: 'e1' }]);
      expect(petsClient.assertPetOwnership).not.toHaveBeenCalled();
    });

    it('el dueño ve el carnet de su mascota (se verifica la propiedad)', async () => {
      repo.findByPetId.mockResolvedValue([{ id: 'e1' }]);

      await expect(service.findByPetId(PET_ID, owner)).resolves.toEqual([{ id: 'e1' }]);
      expect(petsClient.assertPetOwnership).toHaveBeenCalledWith(PET_ID, OWNER_ID);
    });

    it('un dueño ajeno recibe 403 (BR-8) y no se leen eventos', async () => {
      petsClient.assertPetOwnership.mockRejectedValue(new ForbiddenException());

      await expect(service.findByPetId(PET_ID, owner)).rejects.toThrow(ForbiddenException);
      expect(repo.findByPetId).not.toHaveBeenCalled();
    });
  });
});
