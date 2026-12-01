// src/modules/auth/auth.service.ts
import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { User, UserRole } from '../entities/user.entity';
import { RegisterDTO } from '../dto/register.dto';
import { LoginDTO } from '../dto/login.dto';
import { JwtService } from '@nestjs/jwt';

const BCRYPT_COST_FACTOR = 12;
const ACCESS_TOKEN_EXPIRES_IN_SECONDS = 900; // 15m
const REFRESH_TOKEN_EXPIRES_IN = '7d';
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly jwtService: JwtService,
  ) {}

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private getRefreshSecret(): string {
    return (
      this.configService.get<string>('JWT_REFRESH_SECRET') ||
      `${this.configService.get<string>('JWT_SECRET') || 'secretKeyPlaceholder'}_refresh`
    );
  }

  private async issueTokenPair(user: User, clientId?: string) {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      ...(clientId ? { clientId } : {}),
    };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = this.jwtService.sign(
      {
        sub: user.id,
        type: 'refresh',
        jti: crypto.randomUUID(),
      },
      {
        secret: this.getRefreshSecret(),
        expiresIn: REFRESH_TOKEN_EXPIRES_IN,
      },
    );

    user.refreshTokenHash = this.hashToken(refreshToken);
    user.refreshTokenExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
    await this.userRepository.save(user);

    return {
      accessToken,
      refreshToken,
      expiresIn: ACCESS_TOKEN_EXPIRES_IN_SECONDS,
    };
  }

  private sanitizeUser(user: User) {
    const {
      passwordHash: _pw,
      refreshTokenHash: _rt,
      refreshTokenExpiresAt: _rte,
      ...safeUser
    } = user;
    return safeUser;
  }

  /**
   * Registro de un nuevo usuario con rol predeterminado OWNER
   */
  async register(registerDto: RegisterDTO) {
    const { email, password } = registerDto;

    const existingUser = await this.userRepository.findOne({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException(
        'El correo electrónico ya se encuentra registrado',
      );
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_COST_FACTOR);

    const newUser = this.userRepository.create({
      email,
      passwordHash,
      role: UserRole.OWNER,
      status: 'active',
    });

    const savedUser = await this.userRepository.save(newUser);
    return this.sanitizeUser(savedUser);
  }

  /**
   * Login soportando Correo Electrónico o RUT
   */
  async login(loginDto: LoginDTO) {
    const { identifier, password } = loginDto;
    let user: User | null = null;
    let clientId: string | undefined;

    if (identifier.includes('@')) {
      user = await this.userRepository.findOne({
        where: { email: identifier },
      });
    } else {
      try {
        const baseUrl = this.configService.get<string>('clientsServiceUrl');
        const url = `${baseUrl}/v1/clients/id/${identifier}`;
        const response = await firstValueFrom(this.httpService.get(url));
        const userId = response.data?.user_id;
        clientId = response.data?.id;

        if (userId) {
          user = await this.userRepository.findOne({
            where: { id: userId },
          });
        }
      } catch {
        throw new UnauthorizedException('Credenciales inválidas');
      }
    }

    if (!user) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    user.lastLoginAt = new Date();
    const tokens = await this.issueTokenPair(user, clientId);

    return {
      ...this.sanitizeUser(user),
      ...tokens,
    };
  }

  /**
   * Rota el refresh token y emite un nuevo accessToken (15m)
   */
  async refresh(refreshToken: string) {
    let payload: { sub: string; type?: string };
    try {
      payload = this.jwtService.verify<{ sub: string; type?: string }>(
        refreshToken,
        { secret: this.getRefreshSecret() },
      );
    } catch {
      throw new UnauthorizedException('Refresh token inválido o expirado');
    }

    if (payload.type !== 'refresh' || !payload.sub) {
      throw new UnauthorizedException('Refresh token inválido');
    }

    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
    });

    if (
      !user ||
      !user.refreshTokenHash ||
      !user.refreshTokenExpiresAt ||
      user.refreshTokenExpiresAt.getTime() <= Date.now()
    ) {
      throw new UnauthorizedException('Refresh token revocado o expirado');
    }

    const incomingHash = this.hashToken(refreshToken);
    const storedBuf = Buffer.from(user.refreshTokenHash, 'hex');
    const incomingBuf = Buffer.from(incomingHash, 'hex');

    if (
      storedBuf.length !== incomingBuf.length ||
      !crypto.timingSafeEqual(storedBuf, incomingBuf)
    ) {
      throw new UnauthorizedException('Refresh token inválido');
    }

    return this.issueTokenPair(user);
  }

  /**
   * Revoca el refresh token del usuario autenticado
   */
  async logout(userId: string) {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (user) {
      user.refreshTokenHash = null;
      user.refreshTokenExpiresAt = null;
      await this.userRepository.save(user);
    }
    return { message: 'Sesión cerrada correctamente' };
  }

  /**
   * Cambia la contraseña usando bcrypt (coste 12) y revoca el refresh token actual
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) {
      throw new UnauthorizedException('La contraseña actual es incorrecta');
    }

    user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST_FACTOR);
    user.refreshTokenHash = null;
    user.refreshTokenExpiresAt = null;
    await this.userRepository.save(user);

    return { message: 'Contraseña actualizada correctamente' };
  }
}
