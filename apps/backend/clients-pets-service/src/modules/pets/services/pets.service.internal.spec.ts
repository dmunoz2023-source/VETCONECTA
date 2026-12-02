import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { ClientsRepository } from '../../clients/repositories/clients.repository';
import { PetEntity } from '../entities/pet.entity';
import { PetsService } from './pets.service';

/** [FIX-G2] Contrato de GET /internal/pets/:id que consume scheduling-service. */
describe('PetsService.findInternalById', () => {
  const pet = {
    id: '33333333-3333-3333-3333-333333333331',
    clientId: '22222222-2222-2222-2222-222222222222',
    name: 'Polo',
    active: true,
  } as PetEntity;
  const petRepository = { findOne: jest.fn() };
  const clientsRepository = { findById: jest.fn() };
  const service = new PetsService(
    petRepository as unknown as Repository<PetEntity>,
    clientsRepository as unknown as ClientsRepository,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    petRepository.findOne.mockResolvedValue(pet);
  });

  it('incluye el userId del dueño de la mascota', async () => {
    clientsRepository.findById.mockResolvedValue({ userId: 'user-duenio' });

    await expect(service.findInternalById(pet.id)).resolves.toEqual({
      id: pet.id,
      clientId: pet.clientId,
      userId: 'user-duenio',
      name: 'Polo',
      active: true,
    });
    expect(clientsRepository.findById).toHaveBeenCalledWith(pet.clientId);
  });

  it('devuelve userId null si no hay un cliente activo, sin fallar la consulta', async () => {
    clientsRepository.findById.mockResolvedValue(null);

    await expect(service.findInternalById(pet.id)).resolves.toMatchObject({ userId: null });
  });

  it('responde 404 si la mascota no existe', async () => {
    petRepository.findOne.mockResolvedValue(null);

    await expect(service.findInternalById(pet.id)).rejects.toBeInstanceOf(NotFoundException);
    expect(clientsRepository.findById).not.toHaveBeenCalled();
  });
});
