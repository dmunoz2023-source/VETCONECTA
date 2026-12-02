// src/modules/auth/services/auth.service.ts
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { isAxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { User, UserRole, UserStatus } from '../entities/user.entity';
import { RefreshToken } from '../entities/refresh-token.entity';
import { UserRepository } from '../repositories/user.repository';
import { RegisterDTO } from '../dto/register.dto';
import { LoginDTO } from '../dto/login.dto';

export const BCRYPT_COST_FACTOR = 12;
export const ACCESS_TOKEN_TTL_SECONDS = 900;
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface InternalClientLookupResponse {
  id?: string;
  userId?: string;
  user_id?: string;
}

export interface TokenPairResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(RefreshToken)
    private readonly refreshTokenRepository: Repository<RefreshToken>,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly jwtService: JwtService,
    private readonly users: UserRepository,
  ) {}

  /**
   * Registro de un nuevo usuario con rol predeterminado OWNER (FR-1)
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
      status: UserStatus.ACTIVE,
    });

    const savedUser = await this.userRepository.save(newUser);
    return this.sanitizeUser(savedUser);
  }

  /**
   * Login soportando Correo Electrónico o RUT (FR-1, FR-13)
   */
  async login(loginDto: LoginDTO, userAgent?: string) {
    const { identifier, password } = loginDto;
    let user: User | null = null;
    let clientId: string | undefined;

    if (identifier.includes('@')) {
      user = await this.userRepository.findOne({
        where: { email: identifier },
      });
    } else {
      const clientLookup = await this.lookupClientByRut(identifier);
      if (clientLookup?.userId) {
        clientId = clientLookup.id;
        user = await this.userRepository.findOne({
          where: { id: clientLookup.userId },
        });
      }
    }

    if (!user) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    // [X4] Rechazar cuentas suspendidas o inactivas sin revelar el estado de la cuenta
    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    if (user.role === UserRole.OWNER && !clientId) {
      clientId = await this.lookupClientByUserId(user.id);
    }

    user.lastLoginAt = new Date();
    await this.userRepository.save(user);

    const tokens = await this.issueTokenPair(user, clientId, userAgent);
    return {
      ...this.sanitizeUser(user),
      ...tokens,
    };
  }

  /**
   * Rota el refresh token (un solo uso) y emite un nuevo par de tokens (NFR-3 / Mobile I3)
   */
  async refresh(refreshToken: string, userAgent?: string): Promise<TokenPairResponse> {
    let payload: { sub?: string; type?: string };
    try {
      payload = this.jwtService.verify<{ sub?: string; type?: string }>(
        refreshToken,
        { secret: this.getRefreshSecret() },
      );
    } catch {
      throw new UnauthorizedException('Refresh token inválido o expirado');
    }

    if (payload.type !== 'refresh' || !payload.sub) {
      throw new UnauthorizedException('Refresh token inválido');
    }

    const tokenHash = this.hashToken(refreshToken);
    const storedToken = await this.refreshTokenRepository.findOne({
      where: { tokenHash },
    });

    if (!storedToken) {
      throw new UnauthorizedException('Refresh token revocado o inválido');
    }

    if (storedToken.revokedAt) {
      await this.revokeAllUserTokens(storedToken.userId);
      throw new UnauthorizedException('Refresh token revocado o reutilizado');
    }

    if (storedToken.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Refresh token expirado');
    }

    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Usuario no autorizado o inactivo');
    }

    storedToken.revokedAt = new Date();
    await this.refreshTokenRepository.save(storedToken);

    const clientId =
      user.role === UserRole.OWNER
        ? await this.lookupClientByUserId(user.id)
        : undefined;

    return this.issueTokenPair(user, clientId, userAgent);
  }

  /**
   * Revoca el refresh token indicado o todas las sesiones activas del usuario
   */
  async logout(userId: string, refreshToken?: string) {
    if (refreshToken) {
      const tokenHash = this.hashToken(refreshToken);
      await this.refreshTokenRepository.update(
        { userId, tokenHash, revokedAt: IsNull() },
        { revokedAt: new Date() },
      );
    } else {
      await this.revokeAllUserTokens(userId);
    }

    return { message: 'Sesión cerrada correctamente' };
  }

  /**
   * Actualiza el correo electrónico de un usuario desde un servicio interno (K3)
   */
  async updateUserEmail(
    userId: string,
    newEmail: string,
  ): Promise<{ id: string; email: string }> {
    const normalizedEmail = newEmail.trim().toLowerCase();

    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (user.email.trim().toLowerCase() === normalizedEmail) {
      return { id: user.id, email: user.email };
    }

    const existing = await this.userRepository.findOne({
      where: { email: normalizedEmail },
    });
    if (existing && existing.id !== userId) {
      throw new ConflictException(
        'El correo electrónico ya se encuentra registrado',
      );
    }

    user.email = normalizedEmail;
    const saved = await this.userRepository.save(user);
    return { id: saved.id, email: saved.email };
  }

  /**
   * Cambia la contraseña con bcrypt (coste 12) y revoca todas las sesiones activas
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
    await this.userRepository.save(user);
    await this.revokeAllUserTokens(userId);

    return { message: 'Contraseña actualizada correctamente' };
  }

  /**
   * Baja lógica de un usuario (X4): pone la cuenta en estado suspendido sin borrarla
   * y revoca sus sesiones activas. Es idempotente.
   */
  async suspendUser(id: string, actorId: string): Promise<void> {
    if (id === actorId) {
      throw new ForbiddenException('No puedes suspender tu propia cuenta');
    }

    const user = await this.users.findById(id);
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (user.status === UserStatus.SUSPENDED) {
      return;
    }

    await this.users.suspendById(id);
    await this.revokeAllUserTokens(id);
  }

  private async issueTokenPair(
    user: User,
    clientId?: string,
    userAgent?: string,
  ): Promise<TokenPairResponse> {
    const accessPayload: Record<string, unknown> = {
      sub: user.id,
      email: user.email,
      role: user.role,
      ...(user.role === UserRole.OWNER && clientId ? { clientId } : {}),
    };

    const accessToken = this.jwtService.sign(accessPayload);

    const refreshExpiresIn =
      this.configService.get<string>('jwtRefreshExpiresIn') || '7d';
    const refreshToken = this.jwtService.sign(
      {
        sub: user.id,
        type: 'refresh',
        jti: crypto.randomUUID(),
      },
      {
        secret: this.getRefreshSecret(),
        expiresIn: refreshExpiresIn,
      },
    );

    const tokenRecord = this.refreshTokenRepository.create({
      userId: user.id,
      tokenHash: this.hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      revokedAt: null,
      userAgent: userAgent ?? null,
    });
    await this.refreshTokenRepository.save(tokenRecord);

    return {
      accessToken,
      refreshToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    };
  }

  private async revokeAllUserTokens(userId: string): Promise<void> {
    await this.refreshTokenRepository.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  private getRefreshSecret(): string {
    const secret =
      this.configService.get<string>('jwtRefreshSecret') ||
      this.configService.get<string>('JWT_REFRESH_SECRET') ||
      this.configService.get<string>('jwtSecret') ||
      this.configService.get<string>('JWT_SECRET');

    if (!secret) {
      throw new UnauthorizedException('Configuración de JWT incompleta.');
    }
    return secret;
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private sanitizeUser(user: User) {
    const { passwordHash: _, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }

  private getInternalClientConfig(): { baseUrl: string; internalKey: string } {
    const baseUrl = (
      this.configService.get<string>('clientsServiceUrl') ||
      'http://localhost:3002'
    ).replace(/\/+$/, '');
    const internalKey =
      this.configService.get<string>('internalKey') ||
      this.configService.get<string>('INTERNAL_API_KEY') ||
      this.configService.get<string>('INTERNAL_KEY');

    if (!internalKey) {
      this.logger.error(
        'Falta INTERNAL_KEY o INTERNAL_API_KEY para consultar clients-pets-service.',
      );
      throw new ServiceUnavailableException(
        'No fue posible validar el cliente: configuración interna incompleta.',
      );
    }

    return { baseUrl, internalKey };
  }

  private async lookupClientByRut(
    rut: string,
  ): Promise<{ id?: string; userId: string } | null> {
    const { baseUrl, internalKey } = this.getInternalClientConfig();
    const url = `${baseUrl}/internal/clients/by-rut/${encodeURIComponent(rut)}`;

    try {
      const response = await firstValueFrom(
        this.httpService.get<InternalClientLookupResponse>(url, {
          headers: { 'X-Internal-Key': internalKey },
          timeout: 3000,
        }),
      );
      const userId = response.data?.userId ?? response.data?.user_id;
      if (!userId) {
        return null;
      }
      return {
        id: response.data?.id,
        userId,
      };
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 404) {
        return null;
      }
      if (isAxiosError(error)) {
        this.logger.error(
          `Error al consultar clients-pets-service por RUT: ${error.message}`,
        );
        throw new ServiceUnavailableException(
          'No fue posible validar el RUT: el servicio de clientes no está disponible.',
        );
      }
      return null;
    }
  }

  private async lookupClientByUserId(userId: string): Promise<string | undefined> {
    const baseUrl = (
      this.configService.get<string>('clientsServiceUrl') ||
      'http://localhost:3002'
    ).replace(/\/+$/, '');
    const internalKey =
      this.configService.get<string>('internalKey') ||
      this.configService.get<string>('INTERNAL_API_KEY') ||
      this.configService.get<string>('INTERNAL_KEY');

    if (!internalKey) {
      return undefined;
    }

    const url = `${baseUrl}/internal/clients/by-user/${encodeURIComponent(userId)}`;
    try {
      const response = await firstValueFrom(
        this.httpService.get<InternalClientLookupResponse>(url, {
          headers: { 'X-Internal-Key': internalKey },
          timeout: 3000,
        }),
      );
      return response.data?.id;
    } catch {
      return undefined;
    }
  }
}
