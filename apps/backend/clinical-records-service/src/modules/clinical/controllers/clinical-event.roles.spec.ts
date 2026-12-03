import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { ClinicalEventController } from './clinical-event.controller';
import type { ExecutionContext } from '@nestjs/common';

function contextFor(role: 'owner' | 'vet'): ExecutionContext {
  return {
    getHandler: () => ClinicalEventController.prototype.create,
    getClass: () => ClinicalEventController,
    switchToHttp: () => ({
      getRequest: () => ({ user: { role } }),
    }),
  } as unknown as ExecutionContext;
}

describe('ClinicalEventController treatment role restrictions', () => {
  const guard = new RolesGuard(new Reflector());

  it('rejects owners from the vet-only event creation endpoint', () => {
    expect(() => guard.canActivate(contextFor('owner'))).toThrow(
      ForbiddenException,
    );
  });

  it('allows veterinarians to create events with treatments', () => {
    expect(guard.canActivate(contextFor('vet'))).toBe(true);
  });
});
