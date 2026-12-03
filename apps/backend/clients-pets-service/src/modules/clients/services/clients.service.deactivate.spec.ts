import { ConflictException, NotFoundException } from '@nestjs/common';
import { PetsService } from '../../pets/services/pets.service';
import { ClientsRepository } from '../repositories/clients.repository';
import { ClientsService } from './clients.service';

describe('ClientsService.deactivate [X5]', () => {
  const repository = {
    findByIdIncludingInactive: jest.fn(),
    deactivate: jest.fn(),
    findByRut: jest.fn(),
    create: jest.fn(),
  };
  const pets = { findByClientId: jest.fn() };
  const service = new ClientsService(
    repository as unknown as ClientsRepository,
    pets as unknown as PetsService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    pets.findByClientId.mockResolvedValue([]);
  });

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

  it('responde 409 si tiene mascotas activas', async () => {
    repository.findByIdIncludingInactive.mockResolvedValue({ id: 'c1', active: true });
    pets.findByClientId.mockResolvedValue([{ id: 'p1' }]);

    await expect(service.deactivate('c1')).rejects.toThrow(ConflictException);
    expect(repository.deactivate).not.toHaveBeenCalled();
  });

  it('crear con el RUT de un cliente dado de baja responde 409', async () => {
    repository.findByRut.mockResolvedValue({ id: 'c1', active: false });

    await expect(service.create({ rut: '12.345.678-9' } as never)).rejects.toThrow(
      'pertenece a un cliente dado de baja',
    );
    expect(repository.findByRut).toHaveBeenCalledWith('12.345.678-9', { includeInactive: true });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('responde 404 si el cliente no existe', async () => {
    repository.findByIdIncludingInactive.mockResolvedValue(null);

    await expect(service.deactivate('c1')).rejects.toThrow(NotFoundException);
    expect(repository.deactivate).not.toHaveBeenCalled();
  });
});
