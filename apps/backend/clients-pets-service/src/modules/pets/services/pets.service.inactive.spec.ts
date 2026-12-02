import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { ClientsRepository } from '../../clients/repositories/clients.repository';
import { PetEntity } from '../entities/pet.entity';
import { PetsService } from './pets.service';

describe('PetsService - mascotas dadas de baja (includeInactive)', () => {
  const inactivePet = {
    id: 'pet-1',
    clientId: 'client-1',
    name: 'Firulais',
    birthDate: '2020-01-01',
    active: false,
  } as unknown as PetEntity;

  let repo: { find: jest.Mock; findOne: jest.Mock; save: jest.Mock };
  let service: PetsService;

  beforeEach(() => {
    repo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
      save: jest.fn((pet: PetEntity) => Promise.resolve(pet)),
    };
    service = new PetsService(
      repo as unknown as Repository<PetEntity>,
      {} as ClientsRepository,
    );
  });

  describe('findById', () => {
    it('por defecto filtra por active y responde 404 si la mascota está inactiva', async () => {
      repo.findOne.mockResolvedValue(null);

      await expect(service.findById('pet-1')).rejects.toBeInstanceOf(NotFoundException);
      expect(repo.findOne).toHaveBeenCalledWith({ where: { id: 'pet-1', active: true } });
    });

    it('con includeInactive devuelve la ficha de la mascota inactiva', async () => {
      repo.findOne.mockResolvedValue(inactivePet);

      const pet = await service.findById('pet-1', { includeInactive: true });

      expect(repo.findOne).toHaveBeenCalledWith({ where: { id: 'pet-1' } });
      expect(pet.active).toBe(false);
      expect(pet).toHaveProperty('age');
    });
  });

  describe('findByClientId', () => {
    it('por defecto lista solo las activas', async () => {
      await service.findByClientId('client-1');

      expect(repo.find).toHaveBeenCalledWith({
        where: { clientId: 'client-1', active: true },
        order: { name: 'ASC' },
      });
    });

    it('con includeInactive lista también las dadas de baja', async () => {
      repo.find.mockResolvedValue([inactivePet]);

      const pets = await service.findByClientId('client-1', { includeInactive: true });

      expect(repo.find).toHaveBeenCalledWith({
        where: { clientId: 'client-1' },
        order: { name: 'ASC' },
      });
      expect(pets).toHaveLength(1);
    });
  });

  describe('update', () => {
    it('por defecto no encuentra una mascota inactiva (404) y no guarda cambios', async () => {
      repo.findOne.mockResolvedValue(null);

      await expect(service.update('pet-1', { name: 'Otro' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(repo.findOne).toHaveBeenCalledWith({ where: { id: 'pet-1', active: true } });
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('con includeInactive (admin) puede reactivarla', async () => {
      repo.findOne.mockResolvedValue({ ...inactivePet });

      const pet = await service.update('pet-1', { active: true }, { includeInactive: true });

      expect(repo.findOne).toHaveBeenCalledWith({ where: { id: 'pet-1' } });
      expect(pet.active).toBe(true);
    });
  });
});
