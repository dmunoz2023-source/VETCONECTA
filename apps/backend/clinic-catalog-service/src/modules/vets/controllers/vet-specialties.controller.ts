import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrors, FORBIDDEN_STAFF, INVALID_ID, UNAUTHORIZED } from '../../../swagger/api-errors';
import { VET_SPECIALTIES_EXAMPLE } from '../../../swagger/examples';
import { Roles } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { AssignSpecialtyDto } from '../dto/assign-specialty.dto';
import { VetsService } from '../services/vets.service';

/** [G3] Especialidades de un veterinario. Solo recepción y admin. */
@ApiTags('catalog')
@ApiBearerAuth()
@Controller('v1/catalog/vets/:vetId/specialties')
@UseGuards(JwtHeadersGuard, RolesGuard)
@Roles('reception', 'admin')
export class VetSpecialtiesController {
  constructor(private readonly vetsService: VetsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar las especialidades de un veterinario', description: 'Roles: reception, admin.' })
  @ApiParam({ name: 'vetId', description: 'Id de usuario del veterinario.' })
  @ApiOkResponse({ description: 'Especialidades que atiende el veterinario.', schema: { example: VET_SPECIALTIES_EXAMPLE } })
  @ApiErrors({ 400: INVALID_ID, 401: UNAUTHORIZED, 403: FORBIDDEN_STAFF, 404: 'NOT_FOUND: el veterinario no existe.' })
  findAll(@Param('vetId', ParseUUIDPipe) vetId: string) {
    return this.vetsService.findSpecialties(vetId);
  }

  @Post()
  @ApiOperation({ summary: 'Asignar una especialidad a un veterinario', description: 'Roles: reception, admin. Devuelve la lista actualizada de especialidades del veterinario.' })
  @ApiParam({ name: 'vetId', description: 'Id de usuario del veterinario.' })
  @ApiCreatedResponse({ description: 'Especialidad asignada; lista actualizada.', schema: { example: VET_SPECIALTIES_EXAMPLE } })
  @ApiErrors({
    400: INVALID_ID,
    401: UNAUTHORIZED,
    403: FORBIDDEN_STAFF,
    404: 'NOT_FOUND: el veterinario o la especialidad no existen.',
    409: 'CONFLICT: el veterinario ya atiende esta especialidad.',
    422: 'UNPROCESSABLE_ENTITY: la especialidad está desactivada.',
  })
  assign(@Param('vetId', ParseUUIDPipe) vetId: string, @Body() dto: AssignSpecialtyDto) {
    return this.vetsService.assignSpecialty(vetId, dto.specialtyId);
  }

  @Delete(':specialtyId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Quitar una especialidad a un veterinario', description: 'Roles: reception, admin.' })
  @ApiParam({ name: 'vetId', description: 'Id de usuario del veterinario.' })
  @ApiParam({ name: 'specialtyId', description: 'UUID de la especialidad.' })
  @ApiNoContentResponse({ description: 'Especialidad quitada.' })
  @ApiErrors({ 400: INVALID_ID, 401: UNAUTHORIZED, 403: FORBIDDEN_STAFF, 404: 'NOT_FOUND: el veterinario no atiende esta especialidad.' })
  unassign(
    @Param('vetId', ParseUUIDPipe) vetId: string,
    @Param('specialtyId', ParseUUIDPipe) specialtyId: string,
  ) {
    return this.vetsService.unassignSpecialty(vetId, specialtyId);
  }
}
