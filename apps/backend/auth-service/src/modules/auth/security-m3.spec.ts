import { UnauthorizedException, ValidationPipe } from '@nestjs/common';
import * as crypto from 'crypto';
import * as bcrypt from 'bcrypt';

jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => {},
  getRepositoryToken: () => 'UserRepositoryToken',
}));

jest.mock('@nestjs/axios', () => ({
  HttpService: class {},
}));

jest.mock('bcrypt');

import { AuthService } from './services/auth.service';
import { UserRole } from './entities/user.entity';
import { LoginDTO } from './dto/login.dto';

describe('M3 Security Hardening (AuthService, Guards, ValidationPipe)', () => {
  let service: AuthService;
  let userRepository: any;
  let configService: any;
  let httpService: any;
  let jwtService: any;

  const baseUser = {
    id: 'user-uuid-1',
    email: 'owner@vetconecta.cl',
    passwordHash: 'hashed_pw',
    role: UserRole.OWNER,
    status: 'active',
    refreshTokenHash: null as string | null,
    refreshTokenExpiresAt: null as Date | null,
  };

  beforeEach(() => {
    userRepository = {
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(async (u) => u),
    };
    configService = {
      get: jest.fn((key: string) => {
        if (key === 'JWT_SECRET') return 'test-jwt-secret';
        if (key === 'JWT_REFRESH_SECRET') return 'test-refresh-secret';
        return 'http://mock-clients-service';
      }),
    };
    httpService = { get: jest.fn() };
    jwtService = {
      sign: jest.fn().mockReturnValue('signed.jwt.token'),
      verify: jest.fn(),
    };

    service = new AuthService(userRepository, configService, httpService, jwtService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Refresh Token & Logout', () => {
    it('debe rotar el refreshToken cuando es válido y no expiró', async () => {
      const incomingRefresh = 'valid-refresh-token-1';
      const incomingHash = crypto.createHash('sha256').update(incomingRefresh).digest('hex');

      const user = {
        ...baseUser,
        refreshTokenHash: incomingHash,
        refreshTokenExpiresAt: new Date(Date.now() + 60_000),
      };

      jwtService.verify.mockReturnValue({ sub: user.id, type: 'refresh' });
      userRepository.findOne.mockResolvedValue(user);
      jwtService.sign
        .mockReturnValueOnce('new.access.token')
        .mockReturnValueOnce('new.refresh.token');

      const result = await service.refresh(incomingRefresh);

      expect(result.accessToken).toBe('new.access.token');
      expect(result.refreshToken).toBe('new.refresh.token');
      expect(result.expiresIn).toBe(900);
      expect(user.refreshTokenHash).toBe(
        crypto.createHash('sha256').update('new.refresh.token').digest('hex'),
      );
    });

    it('debe lanzar UnauthorizedException si el refreshToken fue revocado', async () => {
      jwtService.verify.mockReturnValue({ sub: baseUser.id, type: 'refresh' });
      userRepository.findOne.mockResolvedValue({ ...baseUser, refreshTokenHash: null });

      await expect(service.refresh('any-token')).rejects.toThrow(UnauthorizedException);
    });

    it('debe revocar el refreshToken en logout', async () => {
      const user = { ...baseUser, refreshTokenHash: 'abc', refreshTokenExpiresAt: new Date() };
      userRepository.findOne.mockResolvedValue(user);

      await service.logout(user.id);

      expect(user.refreshTokenHash).toBeNull();
      expect(user.refreshTokenExpiresAt).toBeNull();
      expect(userRepository.save).toHaveBeenCalledWith(user);
    });
  });

  describe('Change Password (bcrypt cost 12)', () => {
    it('debe hashear la nueva contraseña con factor de coste 12 y revocar refreshToken', async () => {
      const user = { ...baseUser, refreshTokenHash: 'old-hash' };
      userRepository.findOne.mockResolvedValue(user);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (bcrypt.hash as jest.Mock).mockResolvedValue('new-hashed-pw');

      await service.changePassword(user.id, 'oldPass123', 'newPass1234');

      expect(bcrypt.hash).toHaveBeenCalledWith('newPass1234', 12);
      expect(user.refreshTokenHash).toBeNull();
    });
  });

  describe('ValidationPipe estricto (forbidNonWhitelisted)', () => {
    it('debe rechazar con 400 BadRequestException propiedades extra no declaradas en el DTO', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      await expect(
        pipe.transform(
          { identifier: 'user@vetconecta.cl', password: 'secret', role: 'admin' },
          { type: 'body', metatype: LoginDTO },
        ),
      ).rejects.toThrow();
    });
  });
});
