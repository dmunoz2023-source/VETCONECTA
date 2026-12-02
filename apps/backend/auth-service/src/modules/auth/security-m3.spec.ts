import 'reflect-metadata';
import { BadRequestException, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ThrottlerGuard } from '@nestjs/throttler';
import * as crypto from 'crypto';
import * as bcrypt from 'bcrypt';
import { ROLES_KEY } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { AuthController } from './controllers/auth.controller';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDTO } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDTO } from './dto/register.dto';
import { UserRole } from './entities/user.entity';
import { AuthService, BCRYPT_COST_FACTOR } from './services/auth.service';

jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => {},
  getRepositoryToken: () => 'Token',
}));

jest.mock('@nestjs/axios', () => ({
  HttpService: class {},
}));

jest.mock('bcrypt');

describe('Auth Security Hardening [M3]', () => {
  describe('Matriz de guardas, roles y @Throttle en AuthController', () => {
    it.each([
      ['register', 5, 60000],
      ['login', 5, 60000],
      ['refresh', 10, 60000],
    ])('%s está protegido con ThrottlerGuard (%i req / %ims)', (methodName, limit, ttl) => {
      const handler = (AuthController.prototype as any)[methodName];
      const guards = Reflect.getMetadata(GUARDS_METADATA, handler);
      expect(guards).toEqual([ThrottlerGuard]);
      expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(limit);
      expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBe(ttl);
    });

    it.each(['logout', 'getProfile', 'changePassword'])(
      '%s exige JwtHeadersGuard, RolesGuard y los 4 roles válidos (BR-14)',
      (methodName) => {
        const handler = (AuthController.prototype as any)[methodName];
        const guards = Reflect.getMetadata(GUARDS_METADATA, handler);
        const roles = Reflect.getMetadata(ROLES_KEY, handler);

        expect(guards).toEqual([JwtHeadersGuard, RolesGuard]);
        expect(roles).toEqual(['owner', 'vet', 'reception', 'admin']);
      },
    );

    it('suspendUser (DELETE /v1/auth/users/:id) exige JwtHeadersGuard, RolesGuard y solo rol admin (BR-14, X4)', () => {
      const handler = AuthController.prototype.suspendUser;
      const guards = Reflect.getMetadata(GUARDS_METADATA, handler);
      const roles = Reflect.getMetadata(ROLES_KEY, handler);

      expect(guards).toEqual([JwtHeadersGuard, RolesGuard]);
      expect(roles).toEqual(['admin']);
    });

    it('POST /v1/auth/register delega al AuthService real (no placeholder)', async () => {
      const authService = {
        register: jest.fn().mockResolvedValue({ id: 'u-1', email: 'a@b.cl', role: 'owner' }),
      };
      const controller = new AuthController(authService as unknown as AuthService);

      const res = await controller.register({ email: 'a@b.cl', password: 'password123' });

      expect(authService.register).toHaveBeenCalledWith({
        email: 'a@b.cl',
        password: 'password123',
      });
      expect(res).not.toHaveProperty('dataRecibida');
      expect(res).not.toHaveProperty('passwordHash');
    });
  });

  describe('AuthService — Refresh Token Rotation, Logout y Bcrypt 12', () => {
    let service: AuthService;
    let userRepository: any;
    let refreshTokenRepository: any;
    let configService: any;
    let httpService: any;
    let jwtService: any;
    let usersRepository: any;

    const activeUser = {
      id: 'user-owner-1',
      email: 'dueno@vetconecta.cl',
      passwordHash: '$2b$12$hashed',
      role: UserRole.OWNER,
      status: 'active',
      lastLoginAt: null,
    };

    beforeEach(() => {
      userRepository = {
        findOne: jest.fn(),
        create: jest.fn((data: any) => data),
        save: jest.fn(async (data: any) => data),
      };
      refreshTokenRepository = {
        findOne: jest.fn(),
        create: jest.fn((data: any) => data),
        save: jest.fn(async (data: any) => data),
        update: jest.fn(async () => ({ affected: 1 })),
      };
      configService = {
        get: jest.fn((key: string) => {
          if (key === 'jwtSecret' || key === 'JWT_SECRET') return 'access-secret-123';
          if (key === 'jwtRefreshSecret' || key === 'JWT_REFRESH_SECRET') return 'refresh-secret-123';
          if (key === 'jwtRefreshExpiresIn') return '7d';
          if (key === 'clientsServiceUrl') return 'http://clients:3002';
          if (key === 'internalKey') return 'internal-secret';
          return undefined;
        }),
      };
      httpService = { get: jest.fn() };
      jwtService = {
        sign: jest
          .fn()
          .mockReturnValueOnce('new-access-token')
          .mockReturnValueOnce('new-refresh-token'),
        verify: jest.fn(),
      };
      usersRepository = {
        findById: jest.fn(),
        suspendById: jest.fn().mockResolvedValue(true),
      };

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

    it('emite accessToken (expiresIn=900) y refreshToken guardando solo su hash SHA-256', async () => {
      userRepository.findOne.mockResolvedValue({ ...activeUser });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      httpService.get.mockReturnValue({
        subscribe: ({ next }: any) => next({ data: { id: 'client-1' } }),
      });

      const res = await service.login(
        { identifier: 'dueno@vetconecta.cl', password: 'password123' },
        'VetConectaMobile/1.0',
      );

      expect(res.accessToken).toBe('new-access-token');
      expect(res.refreshToken).toBe('new-refresh-token');
      expect(res.expiresIn).toBe(900);
      expect(refreshTokenRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-owner-1',
          tokenHash: crypto.createHash('sha256').update('new-refresh-token').digest('hex'),
          userAgent: 'VetConectaMobile/1.0',
          revokedAt: null,
        }),
      );
    });

    it('rechaza login si la cuenta está inactiva o suspendida', async () => {
      userRepository.findOne.mockResolvedValue({ ...activeUser, status: 'suspended' });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await expect(
        service.login({ identifier: 'dueno@vetconecta.cl', password: 'password123' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('suspendUser revoca los refresh tokens activos al suspender un usuario (X4 + M3)', async () => {
      usersRepository.findById.mockResolvedValue({ ...activeUser });

      await service.suspendUser('user-owner-1', 'admin-1');

      expect(usersRepository.suspendById).toHaveBeenCalledWith('user-owner-1');
      expect(refreshTokenRepository.update).toHaveBeenCalledWith(
        { userId: 'user-owner-1', revokedAt: expect.anything() },
        { revokedAt: expect.any(Date) },
      );
    });

    it('rota refresh token de un solo uso y revoca el anterior', async () => {
      const incomingRefresh = 'old-refresh-token';
      const incomingHash = crypto.createHash('sha256').update(incomingRefresh).digest('hex');

      jwtService.verify.mockReturnValue({ sub: 'user-owner-1', type: 'refresh' });
      refreshTokenRepository.findOne.mockResolvedValue({
        id: 'rt-1',
        userId: 'user-owner-1',
        tokenHash: incomingHash,
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: null,
      });
      userRepository.findOne.mockResolvedValue({ ...activeUser });
      httpService.get.mockReturnValue({
        subscribe: ({ next }: any) => next({ data: { id: 'client-1' } }),
      });

      const res = await service.refresh(incomingRefresh, 'Mobile/2.0');

      expect(refreshTokenRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'rt-1', revokedAt: expect.any(Date) }),
      );
      expect(res).toEqual({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
        expiresIn: 900,
      });
    });

    it('detecta reutilización de refresh token revocado y revoca todas las sesiones del usuario', async () => {
      jwtService.verify.mockReturnValue({ sub: 'user-owner-1', type: 'refresh' });
      refreshTokenRepository.findOne.mockResolvedValue({
        id: 'rt-reused',
        userId: 'user-owner-1',
        tokenHash: 'hash',
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: new Date(),
      });

      await expect(service.refresh('stolen-refresh')).rejects.toThrow(UnauthorizedException);
      expect(refreshTokenRepository.update).toHaveBeenCalledWith(
        { userId: 'user-owner-1', revokedAt: expect.anything() },
        { revokedAt: expect.any(Date) },
      );
    });

    it('rechaza refresh token que no tenga type=refresh', async () => {
      jwtService.verify.mockReturnValue({ sub: 'user-owner-1', role: 'owner' });

      await expect(service.refresh('access-token-misused')).rejects.toThrow(UnauthorizedException);
    });

    it('changePassword usa bcrypt coste 12 y revoca refresh tokens', async () => {
      userRepository.findOne.mockResolvedValue({ ...activeUser });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (bcrypt.hash as jest.Mock).mockResolvedValue('new-hash');

      await service.changePassword('user-owner-1', 'oldpass', 'newpass123');

      expect(BCRYPT_COST_FACTOR).toBe(12);
      expect(bcrypt.hash).toHaveBeenCalledWith('newpass123', 12);
      expect(refreshTokenRepository.update).toHaveBeenCalled();
    });
  });

  describe('Validación global DTO (whitelist + forbidNonWhitelisted)', () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });

    it('rechaza role inyectado en RegisterDTO', async () => {
      await expect(
        pipe.transform(
          { email: 'a@b.cl', password: 'password123', role: 'admin' },
          { type: 'body', metatype: RegisterDTO },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza propiedades extra en LoginDTO, RefreshTokenDto y ChangePasswordDto', async () => {
      await expect(
        pipe.transform(
          { identifier: 'a@b.cl', password: 'password123', isAdmin: true },
          { type: 'body', metatype: LoginDTO },
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        pipe.transform(
          { refreshToken: 'abc', extra: '1' },
          { type: 'body', metatype: RefreshTokenDto },
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        pipe.transform(
          { currentPassword: 'old', newPassword: 'newpassword', role: 'admin' },
          { type: 'body', metatype: ChangePasswordDto },
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
