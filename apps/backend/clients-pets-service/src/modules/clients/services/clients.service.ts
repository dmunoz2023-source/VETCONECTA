import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { AuthInternalClient } from '../clients/auth-internal.client';
import { ClientsRepository } from '../repositories/clients.repository';
import { ChangeClientPasswordDto } from '../dto/change-client-password.dto';
import { CreateClientDto } from '../dto/create-client.dto';
import { UpdateClientDto } from '../dto/update-client.dto';
import { UpdateClientProfileDto } from '../dto/update-client-profile.dto';
import { PetsService, PetVisibility } from '../../pets/services/pets.service';
import { randomUUID } from 'crypto';

const ALLOWED_OWNER_PROFILE_FIELDS = new Set(['email', 'phone']);

@Injectable()
export class ClientsService {
  private readonly logger = new Logger(ClientsService.name);

  constructor(
    private readonly clientsRepository: ClientsRepository,
    @Inject(forwardRef(() => PetsService))
    private readonly petsService: PetsService,
    @Optional()
    private readonly authInternalClient?: AuthInternalClient,
  ) {}

  async findAll(search?: string, page = 1, limit = 10) {
    return this.clientsRepository.findAll({ search, page, limit });
  }

  async create(createClientDto: CreateClientDto) {
    // [X5] El RUT de un cliente dado de baja sigue ocupado (columna única).
    const existingRut = await this.clientsRepository.findByRut(createClientDto.rut, {
      includeInactive: true,
    });
    if (existingRut && !existingRut.active) {
      throw new ConflictException(
        `El RUT ${createClientDto.rut} pertenece a un cliente dado de baja.`,
      );
    }
    if (existingRut) {
      throw new ConflictException(
        `El RUT ${createClientDto.rut} ya se encuentra registrado (UC-05 A1).`,
      );
    }
    // `user_id` es NOT NULL y único: si el panel no envía uno, se genera un UUID propio.
    return this.clientsRepository.create({
      ...createClientDto,
      userId: createClientDto.userId ?? randomUUID(),
    });
  }

  /** Cliente con sus mascotas; las dadas de baja solo con `includeInactive`. */
  async findById(clientId: string, petVisibility: PetVisibility = {}) {
    const client = await this.clientsRepository.findById(clientId);
    if (!client) {
      throw new NotFoundException(
        `El cliente con ID ${clientId} no fue encontrado.`,
      );
    }
    const pets = await this.petsService.findByClientId(clientId, petVisibility);
    return { ...client, pets };
  }

  async update(clientId: string, updateClientDto: UpdateClientDto) {
    const client = await this.clientsRepository.findById(clientId);
    if (!client) {
      throw new NotFoundException(
        `El cliente con ID ${clientId} no fue encontrado.`,
      );
    }
    return this.clientsRepository.update(clientId, updateClientDto);
  }

  /**
   * [X5] Baja lógica del cliente (`active = false`). Es idempotente. Se rechaza si
   * tiene mascotas activas, porque su ficha necesita al dueño. No modifica citas ni
   * cuenta de usuario.
   */
  async deactivate(clientId: string): Promise<void> {
    const client = await this.clientsRepository.findByIdIncludingInactive(clientId);
    if (!client) {
      throw new NotFoundException(
        `El cliente con ID ${clientId} no fue encontrado.`,
      );
    }
    if (!client.active) {
      return;
    }
    const activePets = await this.petsService.findByClientId(clientId);
    if (activePets.length > 0) {
      throw new ConflictException(
        'El cliente tiene mascotas activas. Da de baja o reasigna sus mascotas primero.',
      );
    }
    await this.clientsRepository.deactivate(clientId);
  }

  async getMyProfile(user: JwtPayload) {
    const clientId = await this.resolveClientId(user);
    const client = await this.clientsRepository.findById(clientId);
    if (!client) {
      throw new NotFoundException(
        'No se encontró la ficha del cliente asociado al usuario.',
      );
    }
    return client;
  }

  /**
   * PUT / PATCH /v1/clients/me (K3 / FR-14, BR-15)
   * Permite al dueño editar únicamente correo electrónico y teléfono,
   * validando formato, unicidad y sincronizando el correo en auth-service.
   */
  async updateMyProfile(
    user: JwtPayload,
    updateProfileDto: UpdateClientProfileDto,
  ) {
    this.assertOnlyEditableOwnerFields(updateProfileDto);

    if (
      updateProfileDto.email === undefined &&
      updateProfileDto.phone === undefined
    ) {
      throw new BadRequestException(
        'Debe proporcionar al menos correo electrónico o teléfono para actualizar.',
      );
    }

    const clientId = await this.resolveClientId(user);
    const currentClient = await this.clientsRepository.findById(clientId);
    if (!currentClient) {
      throw new NotFoundException(
        'No se encontró la ficha del cliente asociado al usuario.',
      );
    }

    const updateData: { email?: string; phone?: string } = {};

    if (updateProfileDto.email !== undefined) {
      const normalizedEmail = updateProfileDto.email.trim().toLowerCase();
      const existingByEmail =
        await this.clientsRepository.findByEmail(normalizedEmail);
      if (existingByEmail && existingByEmail.id !== clientId) {
        throw new ConflictException(
          'El correo electrónico ya se encuentra registrado.',
        );
      }
      updateData.email = normalizedEmail;
    }

    if (updateProfileDto.phone !== undefined) {
      updateData.phone = updateProfileDto.phone.trim();
    }

    const previousEmail = currentClient.email.trim().toLowerCase();
    const shouldSyncAuthEmail =
      updateData.email !== undefined &&
      updateData.email !== previousEmail &&
      Boolean(this.authInternalClient);

    if (shouldSyncAuthEmail && this.authInternalClient) {
      await this.authInternalClient.updateUserEmail(
        currentClient.userId,
        updateData.email!,
      );
    }

    try {
      return await this.clientsRepository.update(clientId, updateData);
    } catch (error) {
      if (shouldSyncAuthEmail && this.authInternalClient) {
        try {
          await this.authInternalClient.updateUserEmail(
            currentClient.userId,
            previousEmail,
          );
        } catch (rollbackError) {
          this.logger.error(
            `No se pudo revertir el correo en auth-service para userId=${currentClient.userId}: ${(rollbackError as Error).message}`,
          );
        }
      }
      throw error;
    }
  }

  /**
   * PUT /v1/clients/:id (K3 / FR-14, BR-15)
   * Valida que :id coincida con el cliente del token antes de editar su contacto.
   */
  async updateOwnClientById(
    clientId: string,
    user: JwtPayload,
    updateProfileDto: UpdateClientProfileDto,
  ) {
    const myClientId = await this.resolveClientId(user);
    if (clientId !== myClientId) {
      throw new ForbiddenException(
        'No tienes permiso para editar el perfil de otro cliente (BR-15).',
      );
    }
    return this.updateMyProfile(user, updateProfileDto);
  }

  /**
   * PUT /v1/clients/me/password (K3 / FR-14)
   * Verifica la contraseña actual, guarda la nueva con bcrypt e invalida refresh tokens en auth-service.
   */
  async changeMyPassword(user: JwtPayload, dto: ChangeClientPasswordDto) {
    await this.resolveClientId(user);
    if (!this.authInternalClient) {
      throw new ServiceUnavailableException(
        'El servicio de autenticación no está disponible.',
      );
    }
    return this.authInternalClient.changeUserPassword(
      user.sub,
      dto.currentPassword,
      dto.newPassword,
    );
  }

  async getMyPets(user: JwtPayload) {
    const clientId = await this.resolveClientId(user);
    return this.petsService.findByClientId(clientId);
  }

  async resolveClientId(user: JwtPayload): Promise<string> {
    const clientId =
      user.clientId ?? (await this.clientsRepository.findByUserId(user.sub))?.id;

    if (!clientId) {
      throw new UnauthorizedException(
        'El usuario autenticado no tiene un ID de cliente asociado.',
      );
    }

    return clientId;
  }

  private assertOnlyEditableOwnerFields(
    updateProfileDto: UpdateClientProfileDto,
  ): void {
    const hasProtectedIdentityField =
      updateProfileDto.rut !== undefined ||
      updateProfileDto.firstName !== undefined ||
      updateProfileDto.lastName !== undefined ||
      updateProfileDto.nombres !== undefined ||
      updateProfileDto.apellidos !== undefined;

    const hasDisallowedDefinedKey = Object.entries(updateProfileDto).some(
      ([key, value]) =>
        value !== undefined && !ALLOWED_OWNER_PROFILE_FIELDS.has(key),
    );

    if (hasProtectedIdentityField || hasDisallowedDefinedKey) {
      throw new ForbiddenException(
        'Solo puedes modificar tu correo electrónico y teléfono; no tienes permiso para alterar RUT u otros campos protegidos (BR-15).',
      );
    }
  }
}
