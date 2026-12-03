import 'reflect-metadata';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '@app/shared/decorators/roles.decorator';
import { InternalKeyGuard } from '@app/shared/guards/internal-key.guard';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { InternalClientsController } from './internal/internal-clients.controller';
import { InternalPetsController } from './internal/internal-pets.controller';
import { ClientsController } from './modules/clients/controller/clients.controller';
import { ClientsService } from './modules/clients/services/clients.service';
import { PetsController } from './modules/pets/controllers/pets.controller';
import { PetsService } from './modules/pets/services/pets.service';

const ALL_ROLES: JwtPayload['role'][] = ['owner', 'vet', 'reception', 'admin'];

function effectiveRoles(controllerClass: Function, methodName: string): JwtPayload['role'][] {
  const handler = (controllerClass.prototype as any)[methodName];
  return new Reflector().getAllAndOverride<JwtPayload['role'][]>(ROLES_KEY, [
    handler,
    controllerClass,
  ]);
}

describe('ClientsPetsService — Matriz Endpoint × Rol (BR-14) y Aislamiento (BR-8, BR-15)', () => {
  describe('Guardas de clase y rutas internas', () => {
    it.each([
      ['ClientsController', ClientsController, [JwtHeadersGuard, RolesGuard]],
      ['PetsController', PetsController, [JwtHeadersGuard, RolesGuard]],
      ['InternalClientsController', InternalClientsController, [InternalKeyGuard]],
      ['InternalPetsController', InternalPetsController, [InternalKeyGuard]],
    ])('%s tiene las guardas correctas', (_name, ctrl, expectedGuards) => {
      expect(Reflect.getMetadata(GUARDS_METADATA, ctrl)).toEqual(expectedGuards);
    });
  });

  describe('Matriz Endpoint × Rol (BR-14)', () => {
    const matrix: Array<[Function, string, JwtPayload['role'][]]> = [
      [ClientsController, 'getClients', ['reception', 'admin', 'vet']],
      [ClientsController, 'createClient', ['reception', 'admin']],
      [ClientsController, 'getMyProfile', ['owner']],
      [ClientsController, 'replaceMyProfile', ['owner']],
      [ClientsController, 'updateMyProfile', ['owner']],
      [ClientsController, 'changeMyPassword', ['owner']],
      [ClientsController, 'getMyPets', ['owner']],
      [ClientsController, 'getClient', ['reception', 'admin', 'vet']],
      [ClientsController, 'updateOwnClient', ['owner']],
      [ClientsController, 'updateClient', ['reception', 'admin']],
      [ClientsController, 'deleteClient', ['admin']],
      [PetsController, 'getPet', ['owner', 'vet', 'reception', 'admin']],
      [PetsController, 'create', ['admin', 'reception']],
      [PetsController, 'update', ['admin', 'vet', 'reception']],
      [PetsController, 'remove', ['admin']],
    ];

    it.each(matrix)('%p.%s permite exactamente %j', (ctrl, methodName, allowed) => {
      const roles = effectiveRoles(ctrl, methodName);
      expect(roles).toEqual(allowed);

      const rolesGuard = new RolesGuard(new Reflector());
      for (const role of ALL_ROLES) {
        const ctx: any = {
          getHandler: () => (ctrl.prototype as any)[methodName],
          getClass: () => ctrl,
          switchToHttp: () => ({ getRequest: () => ({ user: { sub: 'u1', role } }) }),
        };

        if (allowed.includes(role)) {
          expect(rolesGuard.canActivate(ctx)).toBe(true);
        } else {
          expect(() => rolesGuard.canActivate(ctx)).toThrow(ForbiddenException);
        }
      }
    });
  });

  describe('Aislamiento de recursos ajenos (BR-8) y perfil propio (BR-15)', () => {
    it('impide a un dueño ver una mascota de otro dueño cambiando el :id en la URL (403 Forbidden)', async () => {
      const petRepo = {
        findOne: jest.fn().mockResolvedValue({
          id: 'pet-de-otro',
          clientId: 'client-B',
          name: 'Toby',
          birthDate: '2022-01-01',
          active: true,
        }),
      };
      const clientsRepo = { findByUserId: jest.fn(), findById: jest.fn() };
      const petsService = new PetsService(petRepo as any, clientsRepo as any);
      const controller = new PetsController(petsService, clientsRepo as any);

      const ownerA: JwtPayload = {
        sub: 'user-A',
        email: 'a@vetconecta.cl',
        role: 'owner',
        clientId: 'client-A',
      };

      await expect(controller.getPet('pet-de-otro', ownerA)).rejects.toThrow(ForbiddenException);
    });

    it('responde 404 si la mascota no existe', async () => {
      const petRepo = { findOne: jest.fn().mockResolvedValue(null) };
      const clientsRepo = { findByUserId: jest.fn(), findById: jest.fn() };
      const petsService = new PetsService(petRepo as any, clientsRepo as any);

      await expect(petsService.findByPetId('client-A', 'pet-inexistente')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('impide al dueño editar su propio RUT o nombre en PATCH /v1/clients/me (BR-15)', async () => {
      const clientsRepo = { findById: jest.fn(), update: jest.fn() };
      const petsService = { findByClientId: jest.fn() };
      const service = new ClientsService(clientsRepo as any, petsService as any);

      const ownerA: JwtPayload = {
        sub: 'user-A',
        email: 'a@vetconecta.cl',
        role: 'owner',
        clientId: 'client-A',
      };

      await expect(
        service.updateMyProfile(ownerA, { rut: '99.999.999-9' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('impide al dueño editar a otro cliente en PUT /v1/clients/:id (403 Forbidden)', async () => {
      const clientsRepo = { findById: jest.fn(), update: jest.fn() };
      const petsService = { findByClientId: jest.fn() };
      const service = new ClientsService(clientsRepo as any, petsService as any);

      const ownerA: JwtPayload = {
        sub: 'user-A',
        email: 'a@vetconecta.cl',
        role: 'owner',
        clientId: 'client-A',
      };

      await expect(
        service.updateOwnClientById('client-B', ownerA, { phone: '+56912345678' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
