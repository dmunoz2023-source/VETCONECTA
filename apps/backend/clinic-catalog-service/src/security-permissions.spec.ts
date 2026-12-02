import 'reflect-metadata';
import { ExecutionContext, ForbiddenException, Type } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { InternalVetsController } from './internal/controllers/internal-vets.controller';
import { InternalKeyGuard } from '@app/shared/guards/internal-key.guard';
import { ClinicController } from './modules/clinic/controllers/clinic.controller';
import { SpecialtiesController } from './modules/specialties/controllers/specialties.controller';
import { VetSpecialtiesController } from './modules/vets/controllers/vet-specialties.controller';
import { VetsController } from './modules/vets/controllers/vets.controller';

const ALL_ROLES: JwtPayload['role'][] = ['owner', 'vet', 'reception', 'admin'];

/** Método del controlador, que es donde Nest guarda los metadatos de la ruta. */
function handlerOf(controllerClass: Type, methodName: string): () => unknown {
  return (controllerClass.prototype as Record<string, () => unknown>)[methodName];
}

function effectiveRoles(controllerClass: Type, methodName: string): JwtPayload['role'][] {
  const handler = handlerOf(controllerClass, methodName);
  return new Reflector().getAllAndOverride<JwtPayload['role'][]>(ROLES_KEY, [
    handler,
    controllerClass,
  ]);
}

describe('ClinicCatalogService — Matriz Endpoint × Rol (BR-14) y BR-11', () => {
  it('ClinicController.getContact es público para botón de emergencia (BR-11)', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, ClinicController)).toBeUndefined();
    expect(Reflect.getMetadata(GUARDS_METADATA, ClinicController.prototype.getContact)).toBeUndefined();
  });

  it('InternalVetsController está protegido por InternalKeyGuard', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, InternalVetsController)).toEqual([InternalKeyGuard]);
  });

  it.each([
    ['SpecialtiesController', SpecialtiesController],
    ['VetsController', VetsController],
    ['VetSpecialtiesController', VetSpecialtiesController],
  ])('%s usa JwtHeadersGuard y RolesGuard', (_name, ctrl) => {
    expect(Reflect.getMetadata(GUARDS_METADATA, ctrl)).toEqual([JwtHeadersGuard, RolesGuard]);
  });

  const matrix: Array<[Type, string, JwtPayload['role'][]]> = [
    [SpecialtiesController, 'findActive', ['owner', 'vet', 'reception', 'admin']],
    [SpecialtiesController, 'findOne', ['owner', 'vet', 'reception', 'admin']],
    [SpecialtiesController, 'create', ['reception', 'admin']],
    [SpecialtiesController, 'update', ['reception', 'admin']],
    [SpecialtiesController, 'remove', ['reception', 'admin']],
    [VetsController, 'findActive', ['owner', 'vet', 'reception', 'admin']],
    [VetSpecialtiesController, 'findAll', ['reception', 'admin']],
    [VetSpecialtiesController, 'assign', ['reception', 'admin']],
    [VetSpecialtiesController, 'unassign', ['reception', 'admin']],
  ];

  it.each(matrix)('%p.%s permite exactamente %j (BR-14)', (ctrl, methodName, allowed) => {
    expect(effectiveRoles(ctrl, methodName)).toEqual(allowed);

    const rolesGuard = new RolesGuard(new Reflector());
    for (const role of ALL_ROLES) {
      const ctx = {
        getHandler: () => handlerOf(ctrl, methodName),
        getClass: () => ctrl,
        switchToHttp: () => ({ getRequest: () => ({ user: { sub: 'u1', role } }) }),
      } as unknown as ExecutionContext;
      if (allowed.includes(role)) {
        expect(rolesGuard.canActivate(ctx)).toBe(true);
      } else {
        expect(() => rolesGuard.canActivate(ctx)).toThrow(ForbiddenException);
      }
    }
  });
});
