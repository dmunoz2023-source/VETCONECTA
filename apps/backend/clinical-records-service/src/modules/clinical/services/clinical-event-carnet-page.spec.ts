import { ForbiddenException } from '@nestjs/common';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { ClientsPetsClient } from '../clients/clients-pets.client';
import { NotificationsClient } from '../clients/notifications.client';
import { ClinicalEventRepository } from '../repositories/clinical-event.repository';
import { ClinicalEventService } from './clinical-event.service';

const PET_ID = '11111111-1111-4111-8111-111111111111';
const owner: JwtPayload = { sub: 'owner-1', email: 'o@vet.cl', role: 'owner', clientId: 'c1' };
const vet: JwtPayload = { sub: 'vet-1', email: 'v@vet.cl', role: 'vet' };

describe('ClinicalEventService.findCarnetPage [M2]', () => {
  const repo = { findHistoryByPetId: jest.fn() };
  const petsClient = { assertPetOwnership: jest.fn() };
  const notificationsClient = { create: jest.fn() };
  let service: ClinicalEventService;

  beforeEach(() => {
    jest.resetAllMocks();
    petsClient.assertPetOwnership.mockResolvedValue(undefined);
    service = new ClinicalEventService(
      repo as unknown as ClinicalEventRepository,
      petsClient as unknown as ClientsPetsClient,
      notificationsClient as unknown as NotificationsClient,
    );
  });

  it('devuelve la página pedida y el total de eventos de la mascota', async () => {
    repo.findHistoryByPetId.mockResolvedValue([[{ id: 'e1' }, { id: 'e2' }], 57]);

    await expect(service.findCarnetPage(PET_ID, vet, 2, 20)).resolves.toEqual({
      events: [{ id: 'e1' }, { id: 'e2' }],
      total: 57,
    });
    expect(repo.findHistoryByPetId).toHaveBeenCalledWith(PET_ID, 2, 20);
  });

  it('el personal clínico no pasa por la verificación de propiedad', async () => {
    repo.findHistoryByPetId.mockResolvedValue([[], 0]);

    await service.findCarnetPage(PET_ID, vet, 1, 10);

    expect(petsClient.assertPetOwnership).not.toHaveBeenCalled();
  });

  it('un dueño solo puede paginar el carnet de su mascota (BR-8)', async () => {
    petsClient.assertPetOwnership.mockRejectedValue(new ForbiddenException());

    await expect(service.findCarnetPage(PET_ID, owner, 1, 10)).rejects.toThrow(ForbiddenException);
    expect(repo.findHistoryByPetId).not.toHaveBeenCalled();
    expect(petsClient.assertPetOwnership).toHaveBeenCalledWith(PET_ID, owner.sub);
  });
});
