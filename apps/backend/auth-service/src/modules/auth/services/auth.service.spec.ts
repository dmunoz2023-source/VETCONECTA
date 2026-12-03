import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { AxiosError, AxiosHeaders } from 'axios';
import { of, throwError } from 'rxjs';
import * as bcrypt from 'bcrypt';

// 1. Mocks de librerías externas para evitar errores en Jest
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => {},
  getRepositoryToken: () => 'UserRepositoryToken',
}));

jest.mock('@nestjs/axios', () => ({
  HttpService: class {},
}));

jest.mock('bcrypt');

import { AuthService } from './auth.service';
import { UserRole } from '../entities/user.entity';

describe('AuthService (Pruebas Unitarias [E1])', () => {
  let service: AuthService;
  let userRepository: any;
  let refreshTokenRepository: any;
  let configService: any;
  let httpService: any;
  let jwtService: any; // <-- 1. Declarar mock de jwtService
  let usersRepository: any; // mock de UserRepository (baja lógica [X4])

  const mockUser = {
    id: 'uuid-1234',
    email: 'test@vetconecta.cl',
    passwordHash: 'hashed_password',
    role: UserRole.OWNER,
    status: 'active',
    lastLoginAt: null,
  };

  beforeEach(() => {
    userRepository = {
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
    };

    refreshTokenRepository = {
      findOne: jest.fn(),
      create: jest.fn((data: any) => data),
      save: jest.fn(async (data: any) => data),
      update: jest.fn(async () => ({ affected: 1 })),
    };

    configService = {
      get: jest.fn((key: string) => {
        if (key === 'clientsServiceUrl') return 'http://mock-clients-service-url';
        if (key === 'internalKey') return 'mock-internal-key';
        if (key === 'jwtSecret' || key === 'JWT_SECRET') return 'test-jwt-secret-key';
        if (key === 'jwtRefreshSecret' || key === 'JWT_REFRESH_SECRET') return 'test-refresh-secret-key';
        if (key === 'jwtRefreshExpiresIn') return '7d';
        return undefined;
      }),
    };

    httpService = {
      get: jest.fn(),
    };

    // 2. Mockear el método .sign() para que emita un token simulado
    jwtService = {
      sign: jest.fn().mockReturnValue('mock_jwt_token'),
      verify: jest.fn(),
    };

    usersRepository = {
      findById: jest.fn(),
      suspendById: jest.fn(),
    };

    // 3. Pasar dependencias actualizadas (M3 + X4)
    service = new AuthService(
      userRepository,
      refreshTokenRepository,
      configService,
      httpService,
      jwtService,
      usersRepository,
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('register', () => {
    it('debe registrar un usuario exitosamente omitiendo la contraseña en el retorno', async () => {
      userRepository.findOne.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed_password');

      const newUser = { ...mockUser };
      userRepository.create.mockReturnValue(newUser);
      userRepository.save.mockResolvedValue(newUser);

      const result = await service.register({
        email: 'test@vetconecta.cl',
        password: 'password123',
      });

      expect(userRepository.findOne).toHaveBeenCalledWith({
        where: { email: 'test@vetconecta.cl' },
      });
      expect(bcrypt.hash).toHaveBeenCalledWith('password123', 12);
      expect(userRepository.save).toHaveBeenCalledWith(newUser);
      expect(result).not.toHaveProperty('passwordHash');
      expect(result.email).toBe('test@vetconecta.cl');
    });

    it('debe lanzar ConflictException si el correo ya está registrado', async () => {
      userRepository.findOne.mockResolvedValue(mockUser);

      await expect(
        service.register({ email: 'test@vetconecta.cl', password: 'password123' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('login', () => {
    it('debe iniciar sesión exitosamente con correo electrónico y generar accessToken', async () => {
      userRepository.findOne.mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      userRepository.save.mockResolvedValue({ ...mockUser, lastLoginAt: new Date() });

      const result = await service.login({
        identifier: 'test@vetconecta.cl',
        password: 'password123',
      });

      expect(userRepository.findOne).toHaveBeenCalledWith({
        where: { email: 'test@vetconecta.cl' },
      });
      expect(bcrypt.compare).toHaveBeenCalledWith('password123', 'hashed_password');
      expect(userRepository.save).toHaveBeenCalled();
      expect(jwtService.sign).toHaveBeenCalled();
      expect(result).toHaveProperty('accessToken', 'mock_jwt_token');
      expect(result).not.toHaveProperty('passwordHash');
    });

    it('debe iniciar sesión exitosamente con RUT mediante la ruta interna y X-Internal-Key', async () => {
      userRepository.findOne.mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      httpService.get.mockReturnValue(
        of({ data: { id: 'client-1234', userId: 'uuid-1234' } }),
      );
      userRepository.save.mockResolvedValue(mockUser);

      const result = await service.login({
        identifier: '12.345.678-9',
        password: 'password123',
      });

      expect(httpService.get).toHaveBeenCalledWith(
        'http://mock-clients-service-url/internal/clients/by-rut/12.345.678-9',
        {
          headers: { 'X-Internal-Key': 'mock-internal-key' },
          timeout: 3000,
        },
      );
      expect(userRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'uuid-1234' },
      });
      expect(jwtService.sign).toHaveBeenCalledWith({
        sub: 'uuid-1234',
        email: 'test@vetconecta.cl',
        role: UserRole.OWNER,
        clientId: 'client-1234',
      });
      expect(result).toHaveProperty('accessToken', 'mock_jwt_token');
    });

    it('debe lanzar UnauthorizedException si el RUT no existe (404 interno)', async () => {
      const notFoundError = new AxiosError(
        'Not Found',
        'ERR_BAD_REQUEST',
        undefined,
        undefined,
        {
          status: 404,
          statusText: 'Not Found',
          headers: {},
          config: { headers: new AxiosHeaders() },
          data: {},
        },
      );
      httpService.get.mockReturnValue(throwError(() => notFoundError));

      await expect(
        service.login({ identifier: '99.999.999-9', password: 'password123' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(userRepository.findOne).not.toHaveBeenCalled();
    });

    it('debe lanzar ServiceUnavailableException si clients-pets-service no está disponible', async () => {
      const networkError = new AxiosError('connect ECONNREFUSED', 'ECONNREFUSED');
      httpService.get.mockReturnValue(throwError(() => networkError));

      await expect(
        service.login({ identifier: '12345678-9', password: 'password123' }),
      ).rejects.toThrow(ServiceUnavailableException);
    });

    it('debe lanzar UnauthorizedException si la contraseña es incorrecta', async () => {
      userRepository.findOne.mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(
        service.login({ identifier: 'test@vetconecta.cl', password: 'wrongpassword' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('debe lanzar UnauthorizedException si el usuario no existe', async () => {
      userRepository.findOne.mockResolvedValue(null);

      await expect(
        service.login({ identifier: 'notfound@vetconecta.cl', password: 'password123' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('[X4] debe rechazar el login de una cuenta suspendida aunque la contraseña sea correcta', async () => {
      userRepository.findOne.mockResolvedValue({ ...mockUser, status: 'suspended' });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await expect(
        service.login({ identifier: 'test@vetconecta.cl', password: 'password123' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(jwtService.sign).not.toHaveBeenCalled();
      expect(userRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('suspendUser [X4]', () => {
    const adminId = 'uuid-admin';

    it('debe suspender la cuenta de un usuario existente y revocar sus refresh tokens', async () => {
      usersRepository.findById.mockResolvedValue(mockUser);
      usersRepository.suspendById.mockResolvedValue(true);

      await expect(service.suspendUser('uuid-1234', adminId)).resolves.toBeUndefined();

      expect(usersRepository.findById).toHaveBeenCalledWith('uuid-1234');
      expect(usersRepository.suspendById).toHaveBeenCalledWith('uuid-1234');
      expect(refreshTokenRepository.update).toHaveBeenCalled();
    });

    it('debe lanzar NotFoundException si el usuario no existe', async () => {
      usersRepository.findById.mockResolvedValue(null);

      await expect(service.suspendUser('uuid-inexistente', adminId)).rejects.toThrow(
        NotFoundException,
      );
      expect(usersRepository.suspendById).not.toHaveBeenCalled();
    });

    it('debe lanzar ForbiddenException si el admin intenta suspender su propia cuenta', async () => {
      await expect(service.suspendUser(adminId, adminId)).rejects.toThrow(ForbiddenException);
      expect(usersRepository.findById).not.toHaveBeenCalled();
      expect(usersRepository.suspendById).not.toHaveBeenCalled();
    });

    it('debe ser idempotente: no vuelve a escribir si la cuenta ya está suspendida', async () => {
      usersRepository.findById.mockResolvedValue({ ...mockUser, status: 'suspended' });

      await expect(service.suspendUser('uuid-1234', adminId)).resolves.toBeUndefined();
      expect(usersRepository.suspendById).not.toHaveBeenCalled();
    });
  });

  describe('updateUserEmail [K3]', () => {
    it('actualiza y normaliza el correo electrónico cuando no existe colisión', async () => {
      userRepository.findOne
        .mockResolvedValueOnce({ ...mockUser })
        .mockResolvedValueOnce(null);
      userRepository.save.mockResolvedValue({
        ...mockUser,
        email: 'nuevo@vetconecta.cl',
      });

      const result = await service.updateUserEmail('uuid-1234', '  NUEVO@VetConecta.cl  ');

      expect(userRepository.findOne).toHaveBeenNthCalledWith(1, { where: { id: 'uuid-1234' } });
      expect(userRepository.findOne).toHaveBeenNthCalledWith(2, {
        where: { email: 'nuevo@vetconecta.cl' },
      });
      expect(userRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'uuid-1234', email: 'nuevo@vetconecta.cl' }),
      );
      expect(result).toEqual({ id: 'uuid-1234', email: 'nuevo@vetconecta.cl' });
    });

    it('es idempotente si el correo coincide con el actual del usuario', async () => {
      userRepository.findOne.mockResolvedValueOnce({ ...mockUser });

      const result = await service.updateUserEmail('uuid-1234', ' TEST@VETCONECTA.CL ');

      expect(result).toEqual({ id: 'uuid-1234', email: 'test@vetconecta.cl' });
      expect(userRepository.save).not.toHaveBeenCalled();
    });

    it('lanza ConflictException (409) si el correo pertenece a otro usuario', async () => {
      userRepository.findOne
        .mockResolvedValueOnce({ ...mockUser })
        .mockResolvedValueOnce({ ...mockUser, id: 'otro-usuario', email: 'ocupado@vetconecta.cl' });

      await expect(
        service.updateUserEmail('uuid-1234', 'ocupado@vetconecta.cl'),
      ).rejects.toThrow(ConflictException);
      expect(userRepository.save).not.toHaveBeenCalled();
    });

    it('lanza NotFoundException si el usuario no existe', async () => {
      userRepository.findOne.mockResolvedValueOnce(null);

      await expect(
        service.updateUserEmail('uuid-inexistente', 'nuevo@vetconecta.cl'),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
