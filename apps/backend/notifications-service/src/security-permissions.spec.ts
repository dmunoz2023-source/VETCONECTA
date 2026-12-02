import 'reflect-metadata';
import { ForbiddenException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { InternalKeyGuard } from '@app/shared/guards/internal-key.guard';
import { OwnershipGuard } from '@app/shared/guards/ownership.guard';
import { RemindersInternalController } from './internal/reminders.internal.controller';

describe('NotificationsService — Seguridad de rutas internas y Ownership (BR-8)', () => {
  it('RemindersInternalController está protegido con InternalKeyGuard', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, RemindersInternalController)).toEqual([
      InternalKeyGuard,
    ]);
  });

  it('OwnershipGuard impide que un dueño consulte avisos de otro :userId en la URL (BR-8)', () => {
    const guard = new OwnershipGuard();

    expect(
      guard.canActivate({
        switchToHttp: () => ({
          getRequest: () => ({
            user: { sub: 'owner-A', role: 'owner', clientId: 'client-A' },
            params: { userId: 'owner-A' },
          }),
        }),
      } as any),
    ).toBe(true);

    expect(() =>
      guard.canActivate({
        switchToHttp: () => ({
          getRequest: () => ({
            user: { sub: 'owner-A', role: 'owner', clientId: 'client-A' },
            params: { userId: 'owner-B' },
          }),
        }),
      } as any),
    ).toThrow(ForbiddenException);
  });
});
