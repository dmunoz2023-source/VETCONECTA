import 'reflect-metadata';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { InternalKeyGuard } from '@app/shared/guards/internal-key.guard';
import { InternalAuthController } from './internal-auth.controller';
import { AuthService } from '../modules/auth/services/auth.service';

describe('InternalAuthController [K3]', () => {
  it('protege las rutas internas con InternalKeyGuard', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, InternalAuthController)).toEqual([
      InternalKeyGuard,
    ]);
  });

  it('delega actualización de correo y cambio de contraseña a AuthService', async () => {
    const authService = {
      updateUserEmail: jest.fn().mockResolvedValue({ id: 'u1', email: 'nuevo@vetconecta.cl' }),
      changePassword: jest.fn().mockResolvedValue({ message: 'Contraseña actualizada correctamente' }),
    };

    const controller = new InternalAuthController(authService as unknown as AuthService);

    await expect(
      controller.updateEmail('u1', { email: 'nuevo@vetconecta.cl' }),
    ).resolves.toEqual({ id: 'u1', email: 'nuevo@vetconecta.cl' });
    expect(authService.updateUserEmail).toHaveBeenCalledWith('u1', 'nuevo@vetconecta.cl');

    await expect(
      controller.changePassword('u1', {
        currentPassword: 'oldPassword1',
        newPassword: 'newPassword1',
      }),
    ).resolves.toEqual({ message: 'Contraseña actualizada correctamente' });
    expect(authService.changePassword).toHaveBeenCalledWith(
      'u1',
      'oldPassword1',
      'newPassword1',
    );
  });
});
