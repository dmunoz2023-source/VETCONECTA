import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ERROR_RESPONSE_SCHEMA } from '@app/shared/swagger/error-response.schema';
import { CurrentUser } from '@app/shared/decorators/current-user.decorator';
import { Roles } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { ClientsRepository } from '../../clients/repositories/clients.repository';
import { CreatePetDto } from '../dto/create-pet.dto';
import { UpdatePetDto } from '../dto/update-pet.dto';
import { assertCanChangeActive, petVisibilityFor } from '../pet-access.policy';
import { PetsService } from '../services/pets.service';
import { PET_DEACTIVATED_EXAMPLE, PET_EXAMPLE } from '../../../swagger/examples';

@ApiTags('pets')
@ApiBearerAuth()
@Controller('v1/pets')
@UseGuards(JwtHeadersGuard, RolesGuard)
export class PetsController {
  constructor(
    private readonly petsService: PetsService,
    private readonly clientsRepository: ClientsRepository,
  ) {}

  /**
   * GET /v1/pets/:id (FR-2, BR-2, BR-8)
   * Ficha de la mascota con la edad calculada al vuelo. El admin también ve
   * las mascotas dadas de baja, para poder reactivarlas con PATCH { active: true };
   * para el resto de los roles una mascota inactiva responde 404.
   */
  @Get(':id')
  @Roles('owner', 'vet', 'reception', 'admin')
  @ApiOperation({ summary: 'Ficha de una mascota', description: 'Con la edad calculada al vuelo (BR-2). El dueño solo accede a las suyas (BR-8): una mascota de otro dueño responde 403.' })
  @ApiParam({ name: 'id', description: 'UUID de la mascota.' })
  @ApiOkResponse({ description: 'Ficha de la mascota con su edad.', schema: { example: PET_EXAMPLE } })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED: falta el token o expiró, o el dueño no tiene ficha de cliente asociada.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiForbiddenResponse({ description: 'FORBIDDEN: el rol no tiene permiso, o la mascota es de otro dueño (BR-8).', schema: ERROR_RESPONSE_SCHEMA })
  @ApiNotFoundResponse({ description: 'NOT_FOUND: la mascota no existe.', schema: ERROR_RESPONSE_SCHEMA })
  async getPet(
    @Param('id') petId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    if (user.role === 'owner') {
      const clientId =
        user.clientId ?? (await this.clientsRepository.findByUserId(user.sub))?.id;

      if (!clientId) {
        throw new UnauthorizedException(
          'El usuario autenticado no tiene un ID de cliente asociado.',
        );
      }
      return this.petsService.findByPetId(clientId, petId);
    }

    return this.petsService.findById(petId, petVisibilityFor(user.role));
  }

  /**
   * POST /v1/pets (FR-5, BR-1)
   * Crea una mascota asociada a un cliente.
   */
  @Post()
  @Roles('admin', 'reception')
  @ApiOperation({ summary: 'Crear una mascota', description: 'Roles: admin, reception. Siempre asociada a un cliente existente (FR-5, BR-1).' })
  @ApiCreatedResponse({ description: 'Mascota creada.', schema: { example: PET_EXAMPLE } })
  @ApiBadRequestResponse({ description: 'VALIDATION_ERROR: cuerpo o parámetros inválidos.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED: falta el token o expiró.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiForbiddenResponse({ description: 'FORBIDDEN: el rol no puede crear mascotas.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiNotFoundResponse({ description: 'NOT_FOUND: el cliente indicado no existe.', schema: ERROR_RESPONSE_SCHEMA })
  async create(@Body() createPetDto: CreatePetDto) {
    return this.petsService.create(createPetDto);
  }

  /**
   * PATCH /v1/pets/:id (FR-5)
   * Actualización parcial de la ficha de la mascota. Cambiar `active` (dar de baja
   * o reactivar) es exclusivo del admin, igual que DELETE: el resto recibe 403.
   * Una mascota inactiva solo la puede editar el admin; para vet y reception es 404,
   * igual que en GET /v1/pets/:id.
   */
  @Patch(':id')
  @Roles('admin', 'vet', 'reception')
  @ApiOperation({ summary: 'Actualizar una mascota', description: 'Roles: admin, vet, reception. Actualización parcial (FR-5).' })
  @ApiParam({ name: 'id', description: 'UUID de la mascota.' })
  @ApiOkResponse({ description: 'Mascota actualizada.', schema: { example: { ...PET_EXAMPLE, color: 'Blanco y gris' } } })
  @ApiBadRequestResponse({ description: 'VALIDATION_ERROR: cuerpo o parámetros inválidos.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED: falta el token o expiró.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiForbiddenResponse({ description: 'FORBIDDEN: el rol no puede editar mascotas.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiNotFoundResponse({ description: 'NOT_FOUND: la mascota no existe.', schema: ERROR_RESPONSE_SCHEMA })
  async update(
    @Param('id') id: string,
    @Body() updatePetDto: UpdatePetDto,
    @CurrentUser() user: JwtPayload,
  ) {
    assertCanChangeActive(user.role, updatePetDto);
    return this.petsService.update(id, updatePetDto, petVisibilityFor(user.role));
  }

  /**
   * DELETE /v1/pets/:id (BR-9)
   * Baja lógica (active = false).
   */
  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Dar de baja una mascota', description: 'Solo admin. Baja lógica (active = false): nunca se borra, para conservar el historial clínico (BR-9).' })
  @ApiParam({ name: 'id', description: 'UUID de la mascota.' })
  @ApiOkResponse({ description: 'Mascota dada de baja.', schema: { example: PET_DEACTIVATED_EXAMPLE } })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED: falta el token o expiró.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiForbiddenResponse({ description: 'FORBIDDEN: el rol no es admin.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiNotFoundResponse({ description: 'NOT_FOUND: la mascota no existe.', schema: ERROR_RESPONSE_SCHEMA })
  async remove(@Param('id') id: string) {
    return this.petsService.softDelete(id);
  }
}