import 'reflect-metadata';
import { ForbiddenException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { AppointmentsController } from './modules/appointments/controllers/appointments.controller';
import { AppointmentsService } from './modules/appointments/services/appointments.service';
import { AvailabilityController } from './modules/availability/controllers/availability.controller';
import { VetBlocksController } from './modules/schedules/controllers/vet-blocks.controller';
import { VetSchedulesController } from './modules/schedules/controllers/vet-schedules.controller';

const ALL_ROLES: JwtPayload['role'][] = ['owner', 'vet', 'reception', 'admin'];

function effectiveGuards(controllerClass: Function, methodName: string) {
  const handler = (controllerClass.prototype as any)[methodName];
  return new Reflector().getAllAndOverride(GUARDS_METADATA, [handler, controllerClass]);
}

function effectiveRoles(controllerClass: Function, methodName: string): JwtPayload['role'][] {
  const handler = (controllerClass.prototype as any)[methodName];
  return new Reflector().getAllAndOverride<JwtPayload['role'][]>(ROLES_KEY, [
    handler,
    controllerClass,
  ]);
}

describe('SchedulingService — Matriz Endpoint × Rol (BR-14) y Aislamiento (BR-8)', () => {
  describe('Matriz Endpoint × Rol (BR-14)', () => {
    const matrix: Array<[Function, string, JwtPayload['role'][]]> = [
      [AppointmentsController, 'getMyCitas', ['owner']],
      [AppointmentsController, 'findAll', ['vet', 'reception', 'admin']],
      [AppointmentsController, 'create', ['owner', 'reception', 'admin']],
      [AppointmentsController, 'cancel', ['owner', 'reception', 'admin']],
      [AppointmentsController, 'updateStatus', ['vet', 'reception', 'admin']],
      [AvailabilityController, 'findFreeBlocks', ['owner', 'vet', 'reception', 'admin']],
      [VetSchedulesController, 'findAll', ['reception', 'admin']],
      [VetSchedulesController, 'create', ['reception', 'admin']],
      [VetSchedulesController, 'update', ['reception', 'admin']],
      [VetSchedulesController, 'remove', ['reception', 'admin']],
      [VetBlocksController, 'findAll', ['reception', 'admin']],
      [VetBlocksController, 'create', ['reception', 'admin']],
      [VetBlocksController, 'update', ['reception', 'admin']],
      [VetBlocksController, 'remove', ['reception', 'admin']],
    ];

    it.each(matrix)('%p.%s tiene JwtHeadersGuard, RolesGuard y roles %j', (ctrl, methodName, allowed) => {
      expect(effectiveGuards(ctrl, methodName)).toEqual([JwtHeadersGuard, RolesGuard]);
      expect(effectiveRoles(ctrl, methodName)).toEqual(allowed);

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

  describe('Aislamiento de citas y recursos ajenos (BR-8)', () => {
    const ownerA: JwtPayload = {
      sub: 'user-A',
      email: 'a@vetconecta.cl',
      role: 'owner',
      clientId: 'client-A',
    };

    it('rechaza listar citas si falta clientId en el token (BR-8)', async () => {
      const service = new AppointmentsService(
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
      );

      await expect(service.findMyCitas(undefined, { page: 1, limit: 10 })).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('impide a un dueño reservar hora para una mascota de otro dueño (BR-8)', async () => {
      const petsLookup = {
        findById: jest.fn().mockResolvedValue({
          id: 'pet-B',
          name: 'Luna',
          clientId: 'client-B',
          ownerUserId: 'user-B',
          active: true,
        }),
      };
      const service = new AppointmentsService(
        {} as any,
        {} as any,
        {} as any,
        petsLookup as any,
        {} as any,
        {} as any,
      );

      await expect(
        service.create(ownerA, {
          petId: 'pet-B',
          vetUserId: 'vet-1',
          specialtyId: 'spec-1',
          startTime: new Date(Date.now() + 3_600_000).toISOString(),
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('impide a un dueño cancelar una cita de otro dueño cambiando el :id en la URL (BR-8)', async () => {
      const repo = {
        findOne: jest.fn().mockResolvedValue({
          id: 'appt-B',
          clientId: 'client-B',
          status: 'booked',
          startTime: new Date(Date.now() + 3_600_000),
        }),
      };
      const dataSource = {
        transaction: jest.fn(async (cb: (manager: any) => Promise<any>) =>
          cb({ getRepository: () => repo }),
        ),
      };
      const service = new AppointmentsService(
        {} as any,
        {} as any,
        dataSource as any,
        {} as any,
        {} as any,
        {} as any,
      );

      await expect(service.cancel(ownerA, 'appt-B')).rejects.toThrow(ForbiddenException);
    });

    it('impide a un veterinario cerrar una cita asignada a otro veterinario', async () => {
      const repo = {
        findOne: jest.fn().mockResolvedValue({
          id: 'appt-1',
          vetUserId: 'vet-A',
          status: 'booked',
        }),
      };
      const dataSource = {
        transaction: jest.fn(async (cb: (manager: any) => Promise<any>) =>
          cb({ getRepository: () => repo }),
        ),
      };
      const service = new AppointmentsService(
        {} as any,
        {} as any,
        dataSource as any,
        {} as any,
        {} as any,
        {} as any,
      );
      const vetB: JwtPayload = { sub: 'vet-B', email: 'vetb@vetconecta.cl', role: 'vet' };

      await expect(service.updateStatus(vetB, 'appt-1', 'completed')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });
});
