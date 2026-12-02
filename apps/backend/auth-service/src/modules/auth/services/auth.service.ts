// src/modules/auth/auth.service.ts
import {
  ForbiddenException,
  NotFoundException,
  Injectable,
  ConflictException,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { isAxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import * as bcrypt from 'bcrypt';
import { User, UserRole, UserStatus } from '../entities/user.entity';
import { UserRepository } from '../repositories/user.repository';
import { RegisterDTO } from '../dto/register.dto';
import { LoginDTO } from '../dto/login.dto';
import { JwtService } from '@nestjs/jwt';

interface InternalClientByRutResponse {
  id?: string;
  userId?: string;
  user_id?: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly jwtService: JwtService,
    private readonly users: UserRepository,
  ) {}

  /**
   * Registro de un nuevo usuario con rol predeterminado OWNER
   */
  async register(registerDto: RegisterDTO) {
    const { email, password } = registerDto;

    // 1. Verificar si el correo ya existe
    const existingUser = await this.userRepository.findOne({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException(
        'El correo electrónico ya se encuentra registrado',
      );
    }

    // 2. Hashear la contraseña con bcrypt (factor de costo 12)
    const passwordHash = await bcrypt.hash(password, 12);

    // 3. Crear entidad asignando rol 'owner' y estado 'active'
    const newUser = this.userRepository.create({
      email,
      passwordHash,
      role: UserRole.OWNER,
      status: 'active',
    });

    const savedUser = await this.userRepository.save(newUser);

    // 4. Omitir el hash de la contraseña en el objeto retornado
    const { passwordHash: _, ...userWithoutPassword } = savedUser;
    return userWithoutPassword;
  }

  /**
   * Login soportando Correo Electrónico o RUT
   */
  async login(loginDto: LoginDTO) {
    const { identifier, password } = loginDto;
    let user: User | null = null;
    let clientId: string | undefined;

    // 1. Si es email (contiene @), buscar directamente en la BD
    if (identifier.includes('@')) {
      user = await this.userRepository.findOne({
        where: { email: identifier },
      });
    } else {
      // 2. Si es RUT, consultar el endpoint interno de 'clients-pets-service'
      const clientLookup = await this.lookupClientByRut(identifier);
      if (clientLookup?.userId) {
        clientId = clientLookup.id;
        user = await this.userRepository.findOne({
          where: { id: clientLookup.userId },
        });
      }
    }

    // 3. Validar si existe el usuario
    if (!user) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    // 4. Comparar contraseñas
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    // 4b. Rechazar cuentas que no están activas (por ejemplo, suspendidas).
    // Se responde igual que con credenciales malas para no revelar el estado de la cuenta.
    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    // 5. Actualizar última fecha de ingreso
    user.lastLoginAt = new Date();
    await this.userRepository.save(user);

    // 6. Retornar datos de usuario excluyendo el hash de la contraseña
    const { passwordHash: _, ...userWithoutPassword } = user;

    const payload: Record<string, unknown> = {
      sub: user.id,
      email: user.email,
      role: user.role,
      ...(user.role === UserRole.OWNER && clientId ? { clientId } : {}),
    };

    const accessToken = this.jwtService.sign(payload);
    return { ...userWithoutPassword, accessToken };
  }

  private async lookupClientByRut(
    rut: string,
  ): Promise<{ id?: string; userId: string } | null> {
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
        'No fue posible validar el RUT: configuración interna incompleta.',
      );
    }

    const url = `${baseUrl}/internal/clients/by-rut/${encodeURIComponent(rut)}`;
    try {
      const response = await firstValueFrom(
        this.httpService.get<InternalClientByRutResponse>(url, {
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

  /**
   * Baja lógica de un usuario (X4): pone la cuenta en estado suspendido sin borrarla.
   * Es idempotente: suspender una cuenta ya suspendida no es un error.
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
  }
}
