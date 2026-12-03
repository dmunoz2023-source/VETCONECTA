import { NotFoundException } from '@nestjs/common';
import { PetsService } from '../../pets/services/pets.service';
import { ClientsRepository } from '../repositories/clients.repository';
import { ClientsService } from './clients.service';

describe('ClientsService.deactivate [X5]', () => {
  const repository = { findByIdIncludingInactive: jest.fn(), deactivate: jest.fn() };
  const service = new ClientsService(
    repository as unknown as ClientsRepository,
    {} as PetsService,
  );

  beforeEach(() => jest.resetAllMocks());

  it('da de baja un cliente activo', async () => {
    repository.findByIdIncludingInactive.mockResolvedValue({ id: 'c1', active: true });

    await service.deactivate('c1');

    expect(repository.deactivate).toHaveBeenCalledWith('c1');
  });

  it('repetir sobre un cliente dado de baja no vuelve a escribir', async () => {
    repository.findByIdIncludingInactive.mockResolvedValue({ id: 'c1', active: false });

    await expect(service.deactivate('c1')).resolves.toBeUndefined();
    expect(repository.deactivate).not.toHaveBeenCalled();
  });

  it('responde 404 si el cliente no existe', async () => {
    repository.findByIdIncludingInactive.mockResolvedValue(null);

    await expect(service.deactivate('c1')).rejects.toThrow(NotFoundException);
    expect(repository.deactivate).not.toHaveBeenCalled();
  });
});
