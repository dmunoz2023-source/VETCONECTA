import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { ClientsRepository } from '../../clients/repositories/clients.repository';
import { PetEntity } from '../entities/pet.entity';
import { PetsService } from './pets.service';

describe('PetsService - mascotas dadas de baja (baja lógica)', () => {
  const inactivePet = {
    id: 'pet-1',
    clientId: 'client-1',
    name: 'Firulais',
    birthDate: '2020-01-01',
    active: false,
  } as unknown as PetEntity;

  let repo: { find: jest.Mock; findOne: jest.Mock };
  let service: PetsService;

  beforeEach(() => {
    repo = { find: jest.fn().mockResolvedValue([]), findOne: jest.fn() };
    service = new PetsService(
      repo as unknown as Repository<PetEntity>,
      {} as ClientsRepository,
    );
  });

  it('findById devuelve la ficha aunque la mascota esté inactiva', async () => {
    repo.findOne.mockResolvedValue(inactivePet);

    const pet = await service.findById('pet-1');

    expect(repo.findOne).toHaveBeenCalledWith({ where: { id: 'pet-1' } });
    expect(pet.active).toBe(false);
    expect(pet).toHaveProperty('age');
  });

  it('findById responde 404 si la mascota no existe', async () => {
    repo.findOne.mockResolvedValue(null);

    await expect(service.findById('pet-x')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('findByClientId lista todas las mascotas del cliente, activas e inactivas', async () => {
    repo.find.mockResolvedValue([inactivePet]);

    const pets = await service.findByClientId('client-1');

    expect(repo.find).toHaveBeenCalledWith({
      where: { clientId: 'client-1' },
      order: { name: 'ASC' },
    });
    expect(pets).toHaveLength(1);
  });

  it('findActiveByClientId lista solo las activas (selector del dueño)', async () => {
    await service.findActiveByClientId('client-1');

    expect(repo.find).toHaveBeenCalledWith({
      where: { clientId: 'client-1', active: true },
      order: { name: 'ASC' },
    });
  });
});
