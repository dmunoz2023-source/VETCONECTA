import 'reflect-metadata';
import { NotFoundException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';

// libs/shared importa @nestjs/common desde la raíz del monorepo (ESM), que jest no carga.
jest.mock('@app/shared/guards/internal-key.guard', () => ({
  InternalKeyGuard: class MockInternalKeyGuard {},
}));

import { InternalKeyGuard } from '@app/shared/guards/internal-key.guard';
import { ClientsRepository } from '../modules/clients/repositories/clients.repository';
import { InternalClientsController } from './internal-clients.controller';

describe('InternalClientsController', () => {
  let controller: InternalClientsController;
  let clientsRepository: { findByRut: jest.Mock };

  beforeEach(() => {
    clientsRepository = {
      findByRut: jest.fn(),
    };
    controller = new InternalClientsController(
      clientsRepository as unknown as ClientsRepository,
    );
  });

  it('está protegido por InternalKeyGuard', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, InternalClientsController);
    expect(guards).toEqual([InternalKeyGuard]);
  });

  it('retorna id, userId, rut y active cuando existe un cliente activo para el RUT', async () => {
    clientsRepository.findByRut.mockResolvedValue({
      id: '22222222-2222-2222-2222-222222222222',
      userId: '55555555-5555-5555-5555-555555555553',
      rut: '12.345.678-9',
      firstName: 'Owner',
      lastName: 'One',
      email: 'dueno1@vetconecta.cl',
      active: true,
    });

    await expect(controller.getInternalClientByRut('12345678-9')).resolves.toEqual({
      id: '22222222-2222-2222-2222-222222222222',
      userId: '55555555-5555-5555-5555-555555555553',
      rut: '12.345.678-9',
      active: true,
    });
    expect(clientsRepository.findByRut).toHaveBeenCalledWith('12345678-9');
  });

  it('lanza NotFoundException cuando no existe cliente activo para el RUT', async () => {
    clientsRepository.findByRut.mockResolvedValue(null);

    await expect(controller.getInternalClientByRut('99999999-9')).rejects.toThrow(
      NotFoundException,
    );
  });
});
