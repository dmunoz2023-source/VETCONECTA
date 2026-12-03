import 'reflect-metadata';
import { ForbiddenException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { of } from 'rxjs';
import { ROLES_KEY } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { ClientsPetsClient } from './modules/clinical/clients/clients-pets.client';
import { ClinicalEventController } from './modules/clinical/controllers/clinical-event.controller';
import { ClinicalEventService } from './modules/clinical/services/clinical-event.service';
import { HistoryController } from './modules/history/controllers/history.controller';

const ALL_ROLES: JwtPayload['role'][] = ['owner', 'vet', 'reception', 'admin'];

describe('ClinicalRecordsService — Matriz Endpoint × Rol (BR-14) y Ownership (BR-8)', () => {
  it('ClinicalEventController usa JwtHeadersGuard y RolesGuard', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, ClinicalEventController)).toEqual([
      JwtHeadersGuard,
      RolesGuard,
    ]);
  });

  it.each<[string, JwtPayload['role'][]]>([
    ['create', ['vet']],
    ['update', ['vet', 'admin']],
    ['getCarnet', ['owner', 'vet', 'reception', 'admin']],
    ['getTreatments', ['owner', 'vet', 'reception', 'admin']],
  ])('ClinicalEventController.%s permite exactamente %j (BR-14)', (methodName, allowed) => {
    const handler = (ClinicalEventController.prototype as any)[methodName];
    const roles = Reflect.getMetadata(ROLES_KEY, handler);
    expect(roles).toEqual(allowed);

    const rolesGuard = new RolesGuard(new Reflector());
    for (const role of ALL_ROLES) {
      const ctx: any = {
        getHandler: () => handler,
        getClass: () => ClinicalEventController,
        switchToHttp: () => ({ getRequest: () => ({ user: { sub: 'u1', role } }) }),
      };
      if (allowed.includes(role)) {
        expect(rolesGuard.canActivate(ctx)).toBe(true);
      } else {
        expect(() => rolesGuard.canActivate(ctx)).toThrow(ForbiddenException);
      }
    }
  });

  // [F3] El historial vive en su propio controlador; el dueño entra, pero solo a sus mascotas (BR-8).
  it('HistoryController.getHistory exige los guards y admite los cuatro roles (BR-14)', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, HistoryController)).toEqual([
      JwtHeadersGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, HistoryController.prototype.getHistory)).toEqual([
      'owner',
      'vet',
      'reception',
      'admin',
    ]);
  });

  it('impide a un dueño consultar el carnet de una mascota ajena cambiando :petId en la URL (BR-8)', async () => {
    const httpService = {
      get: jest.fn().mockReturnValue(of({ status: 403, data: {} })),
    };
    const configService = {
      get: jest.fn((key: string) => {
        if (key === 'internalApiKey' || key === 'INTERNAL_API_KEY') return 'secret';
        if (key === 'clientsServiceUrl') return 'http://clients:3002';
        return undefined;
      }),
    };
    const clientsPetsClient = new ClientsPetsClient(httpService as any, configService as any);
    const repo = {
      findByPetId: jest.fn(),
      findHistoryByPetId: jest.fn(),
      findTreatmentsByPetId: jest.fn(),
    };
    const service = new ClinicalEventService(repo as any, clientsPetsClient, {
      create: jest.fn(),
    } as any);

    const ownerA: JwtPayload = {
      sub: 'user-A',
      email: 'a@vetconecta.cl',
      role: 'owner',
      clientId: 'client-A',
    };

    await expect(service.findByPetId('pet-de-otro', ownerA)).rejects.toThrow(ForbiddenException);
    await expect(service.findCarnetPage('pet-de-otro', ownerA, 1, 10)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.findTreatmentsByPetId('pet-de-otro', ownerA, false)).rejects.toThrow(
      ForbiddenException,
    );
    expect(repo.findByPetId).not.toHaveBeenCalled();
    expect(repo.findTreatmentsByPetId).not.toHaveBeenCalled();
  });
});
