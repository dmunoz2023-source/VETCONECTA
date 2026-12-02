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
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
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
  async remove(@Param('id') id: string) {
    return this.petsService.softDelete(id);
  }
}