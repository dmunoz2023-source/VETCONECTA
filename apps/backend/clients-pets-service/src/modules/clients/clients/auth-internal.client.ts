import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfig } from '../../../config/configuration';

const INTERNAL_TIMEOUT_MS = 3000;

/**
 * Cliente HTTP síncrono interno hacia auth-service (K3 / FR-14).
 * Mantiene el aislamiento de esquemas DB sin consultas cruzadas a auth.users.
 */
@Injectable()
export class AuthInternalClient {
  private readonly logger = new Logger(AuthInternalClient.name);

  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  async updateUserEmail(userId: string, email: string): Promise<void> {
    await this.sendRequest<{ id: string; email: string }>(
      `${this.getBaseUrl()}/internal/auth/users/${encodeURIComponent(userId)}/email`,
      'PATCH',
      { email },
      'actualizar el correo en el servicio de autenticación',
    );
  }

  async changeUserPassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    return this.sendRequest<{ message: string }>(
      `${this.getBaseUrl()}/internal/auth/users/${encodeURIComponent(userId)}/password`,
      'PUT',
      { currentPassword, newPassword },
      'actualizar la contraseña en el servicio de autenticación',
    );
  }

  private getBaseUrl(): string {
    return (this.config.get('authServiceUrl', { infer: true }) || 'http://localhost:3001').replace(
      /\/+$/,
      '',
    );
  }

  private getInternalKey(): string {
    const internalKey =
      this.config.get('internalKey', { infer: true }) ||
      process.env.INTERNAL_API_KEY ||
      process.env.INTERNAL_KEY ||
      '';

    if (!internalKey) {
      this.logger.error('Falta INTERNAL_KEY o INTERNAL_API_KEY para comunicarse con auth-service.');
      throw new ServiceUnavailableException(
        'No fue posible comunicarse con el servicio de autenticación: configuración interna incompleta.',
      );
    }
    return internalKey;
  }

  private async sendRequest<T>(
    url: string,
    method: 'PATCH' | 'PUT',
    payload: Record<string, unknown>,
    actionLabel: string,
  ): Promise<T> {
    const internalKey = this.getInternalKey();
    let response: Response;

    try {
      response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Key': internalKey,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(INTERNAL_TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.error(`Error al ${actionLabel}: ${(error as Error).message}`);
      throw new ServiceUnavailableException(`No fue posible ${actionLabel}.`);
    }

    if (response.ok) {
      return (await response.json()) as T;
    }

    const message = await this.extractErrorMessage(response);

    if (response.status === 409) {
      throw new ConflictException(message || 'El correo electrónico ya se encuentra registrado.');
    }
    if (response.status === 401) {
      throw new UnauthorizedException(message || 'La contraseña actual es incorrecta');
    }
    if (response.status === 400) {
      throw new BadRequestException(message || 'Datos inválidos.');
    }
    if (response.status === 404) {
      throw new NotFoundException(message || 'Usuario no encontrado.');
    }

    this.logger.error(`auth-service respondió ${response.status} al ${actionLabel}: ${message}`);
    throw new ServiceUnavailableException(`No fue posible ${actionLabel}.`);
  }

  private async extractErrorMessage(response: Response): Promise<string | undefined> {
    try {
      const body = (await response.json()) as { message?: string | string[] };
      if (Array.isArray(body?.message)) {
        return body.message.join(', ');
      }
      return body?.message;
    } catch {
      return undefined;
    }
  }
}
