import 'reflect-metadata';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { ChangeClientPasswordDto } from '../dto/change-client-password.dto';
import { UpdateClientProfileDto } from '../dto/update-client-profile.dto';
import { ClientsService } from './clients.service';

describe('ClientsService — K3 Edición de datos del dueño (FR-14, BR-15)', () => {
  let service: ClientsService;
  let clientsRepository: any;
  let petsService: any;
  let authInternalClient: any;

  const ownerA: JwtPayload = {
    sub: '55555555-5555-5555-5555-555555555553',
    email: 'dueno1@vetconecta.cl',
    role: 'owner',
    clientId: '22222222-2222-2222-2222-222222222222',
  };

  const clientA = {
    id: '22222222-2222-2222-2222-222222222222',
    userId: '55555555-5555-5555-5555-555555555553',
    rut: '12.345.678-9',
    firstName: 'Owner',
    lastName: 'One',
    email: 'dueno1@vetconecta.cl',
    phone: '+56911111111',
    address: 'Av. Alemania 1234',
    district: 'Temuco',
    active: true,
  };

  beforeEach(() => {
    clientsRepository = {
      findAll: jest.fn(),
      findById: jest.fn().mockResolvedValue({ ...clientA }),
      findByUserId: jest.fn(),
      findByRut: jest.fn(),
      findByEmail: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
      update: jest.fn(async (_id: string, data: Record<string, unknown>) => ({
        ...clientA,
        ...data,
      })),
    };
    petsService = {
      findByClientId: jest.fn().mockResolvedValue([]),
    };
    authInternalClient = {
      updateUserEmail: jest.fn().mockResolvedValue(undefined),
      changeUserPassword: jest
        .fn()
        .mockResolvedValue({ message: 'Contraseña actualizada correctamente' }),
    };

    service = new ClientsService(clientsRepository, petsService, authInternalClient);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('actualiza correo y teléfono normalizados, valida unicidad y sincroniza en auth-service', async () => {
    const res = await service.updateMyProfile(ownerA, {
      email: '  Nuevo.Correo@VetConecta.cl ',
      phone: ' +56987654321 ',
    });

    expect(clientsRepository.findByEmail).toHaveBeenCalledWith('nuevo.correo@vetconecta.cl');
    expect(authInternalClient.updateUserEmail).toHaveBeenCalledWith(
      clientA.userId,
      'nuevo.correo@vetconecta.cl',
    );
    expect(clientsRepository.update).toHaveBeenCalledWith(clientA.id, {
      email: 'nuevo.correo@vetconecta.cl',
      phone: '+56987654321',
    });
    expect(res).toEqual(
      expect.objectContaining({
        id: clientA.id,
        email: 'nuevo.correo@vetconecta.cl',
        phone: '+56987654321',
      }),
    );
  });

  it('actualiza solo teléfono sin invocar sincronización de correo en auth-service', async () => {
    const res = await service.updateMyProfile(ownerA, { phone: '+56999998888' });

    expect(clientsRepository.findByEmail).not.toHaveBeenCalled();
    expect(authInternalClient.updateUserEmail).not.toHaveBeenCalled();
    expect(clientsRepository.update).toHaveBeenCalledWith(clientA.id, {
      phone: '+56999998888',
    });
    expect(res).toEqual(expect.objectContaining({ phone: '+56999998888' }));
  });

  it('permite enviar el mismo correo actual sin fallar por conflicto 409 ni re-sincronizar', async () => {
    clientsRepository.findByEmail.mockResolvedValue({ ...clientA });

    await service.updateMyProfile(ownerA, {
      email: 'DUENO1@VETCONECTA.CL',
      phone: '+56922223333',
    });

    expect(authInternalClient.updateUserEmail).not.toHaveBeenCalled();
    expect(clientsRepository.update).toHaveBeenCalledWith(clientA.id, {
      email: 'dueno1@vetconecta.cl',
      phone: '+56922223333',
    });
  });

  it('lanza ConflictException (409) si el correo ya pertenece a otro cliente', async () => {
    clientsRepository.findByEmail.mockResolvedValue({
      ...clientA,
      id: 'otro-client-id',
      email: 'usado@vetconecta.cl',
    });

    await expect(
      service.updateMyProfile(ownerA, { email: 'usado@vetconecta.cl' }),
    ).rejects.toThrow(ConflictException);
    expect(authInternalClient.updateUserEmail).not.toHaveBeenCalled();
    expect(clientsRepository.update).not.toHaveBeenCalled();
  });

  it('propaga ConflictException (409) si el correo ya existe en auth-service y no actualiza clients', async () => {
    authInternalClient.updateUserEmail.mockRejectedValue(
      new ConflictException('El correo electrónico ya se encuentra registrado'),
    );

    await expect(
      service.updateMyProfile(ownerA, { email: 'vet@vetconecta.cl' }),
    ).rejects.toThrow(ConflictException);
    expect(clientsRepository.update).not.toHaveBeenCalled();
  });

  it('revierte el correo en auth-service si falla la persistencia local en clients', async () => {
    clientsRepository.update.mockRejectedValue(new Error('DB write error'));

    await expect(
      service.updateMyProfile(ownerA, { email: 'nuevo@vetconecta.cl' }),
    ).rejects.toThrow('DB write error');

    expect(authInternalClient.updateUserEmail).toHaveBeenNthCalledWith(
      1,
      clientA.userId,
      'nuevo@vetconecta.cl',
    );
    expect(authInternalClient.updateUserEmail).toHaveBeenNthCalledWith(
      2,
      clientA.userId,
      'dueno1@vetconecta.cl',
    );
  });

  it.each([
    [{ rut: '99.999.999-9' }],
    [{ firstName: 'Otro' }],
    [{ lastName: 'Apellido' }],
    [{ nombres: 'Otro' }],
    [{ apellidos: 'Apellido' }],
    [{ active: false } as unknown as UpdateClientProfileDto],
    [{ address: 'Otra calle' } as unknown as UpdateClientProfileDto],
  ])('rechaza con 403 ForbiddenException cualquier campo protegido %j (BR-15)', async (payload) => {
    await expect(service.updateMyProfile(ownerA, payload)).rejects.toThrow(ForbiddenException);
    expect(clientsRepository.update).not.toHaveBeenCalled();
  });

  it('lanza BadRequestException (400) si el cuerpo no incluye correo ni teléfono', async () => {
    await expect(service.updateMyProfile(ownerA, {})).rejects.toThrow(BadRequestException);
  });

  it('updateOwnClientById permite editar cuando :id coincide con el clientId del token', async () => {
    const res = await service.updateOwnClientById(clientA.id, ownerA, {
      phone: '+56944445555',
    });

    expect(res).toEqual(expect.objectContaining({ phone: '+56944445555' }));
  });

  it('updateOwnClientById responde 403 Forbidden cuando :id pertenece a otro cliente', async () => {
    await expect(
      service.updateOwnClientById('99999999-9999-9999-9999-999999999999', ownerA, {
        phone: '+56944445555',
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(clientsRepository.update).not.toHaveBeenCalled();
  });

  it('changeMyPassword delega al endpoint interno de auth-service y propaga 401 si la clave actual falla', async () => {
    const res = await service.changeMyPassword(ownerA, {
      currentPassword: 'actual123',
      newPassword: 'nuevaPassword123',
    });

    expect(authInternalClient.changeUserPassword).toHaveBeenCalledWith(
      ownerA.sub,
      'actual123',
      'nuevaPassword123',
    );
    expect(res).toEqual({ message: 'Contraseña actualizada correctamente' });

    authInternalClient.changeUserPassword.mockRejectedValueOnce(
      new UnauthorizedException('La contraseña actual es incorrecta'),
    );

    await expect(
      service.changeMyPassword(ownerA, {
        currentPassword: 'incorrecta',
        newPassword: 'nuevaPassword123',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('changeMyPassword lanza 503 si AuthInternalClient no está disponible', async () => {
    const serviceWithoutAuthClient = new ClientsService(clientsRepository, petsService);

    await expect(
      serviceWithoutAuthClient.changeMyPassword(ownerA, {
        currentPassword: 'actual123',
        newPassword: 'nuevaPassword123',
      }),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('lanza NotFoundException si no existe la ficha del cliente al actualizar', async () => {
    clientsRepository.findById.mockResolvedValue(null);

    await expect(
      service.updateMyProfile(ownerA, { phone: '+56912345678' }),
    ).rejects.toThrow(NotFoundException);
  });

  describe('Validación de DTOs con ValidationPipe (whitelist + forbidNonWhitelisted)', () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });

    it('rechaza formato inválido de correo o teléfono y campos no permitidos (400)', async () => {
      await expect(
        pipe.transform(
          { email: 'correo-no-valido' },
          { type: 'body', metatype: UpdateClientProfileDto },
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        pipe.transform(
          { phone: 'abc' },
          { type: 'body', metatype: UpdateClientProfileDto },
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        pipe.transform(
          { address: 'Calle 1', role: 'admin' },
          { type: 'body', metatype: UpdateClientProfileDto },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('acepta rut en UpdateClientProfileDto para que el servicio responda 403 explícito (BR-15)', async () => {
      const transformed = await pipe.transform(
        { rut: '99.999.999-9' },
        { type: 'body', metatype: UpdateClientProfileDto },
      );
      expect(transformed.rut).toBe('99.999.999-9');
    });

    it('valida ChangeClientPasswordDto (mínimo 6 caracteres y prohíbe propiedades extra)', async () => {
      await expect(
        pipe.transform(
          { currentPassword: 'old', newPassword: '123' },
          { type: 'body', metatype: ChangeClientPasswordDto },
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        pipe.transform(
          { currentPassword: 'old123', newPassword: 'newPassword123', extra: true },
          { type: 'body', metatype: ChangeClientPasswordDto },
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
