import { ForbiddenException } from '@nestjs/common';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import {
  ClinicalEventType,
  CreateClinicalEventDto,
  UpdateClinicalEventDto,
} from '../dto/create-clinical-event.dto';
import { ClinicalEventRepository } from '../repositories/clinical-event.repository';
import { ClientsPetsClient } from '../clients/clients-pets.client';
import { ClinicalEventService } from './clinical-event.service';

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

describe('ClinicalEventService K1 treatment regimens', () => {
  const repository = {
    findById: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    findTreatmentsByPetId: jest.fn(),
  };
  const clientsPetsClient = {
    assertPetExists: jest.fn(),
    assertPetOwnership: jest.fn(),
  };
  let service: ClinicalEventService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new ClinicalEventService(
      repository as unknown as ClinicalEventRepository,
      clientsPetsClient as unknown as ClientsPetsClient,
    );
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
    );
  });
});
