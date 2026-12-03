import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { SPECIALTY_EXAMPLE } from '../../../swagger/examples';
import { Roles } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { CreateSpecialtyDto } from '../dto/create-specialty.dto';
import { UpdateSpecialtyDto } from '../dto/update-specialty.dto';
import { SpecialtiesService } from '../services/specialties.service';

/** [G3] Lectura para cualquier usuario autenticado; escritura solo recepción y admin. */
@ApiTags('catalog')
@ApiBearerAuth()
@Controller('v1/catalog/specialties')
@UseGuards(JwtHeadersGuard, RolesGuard)
export class SpecialtiesController {
  constructor(private readonly specialtiesService: SpecialtiesService) {}

  @Get()
  @Roles('owner', 'vet', 'reception', 'admin')
  @ApiOperation({ summary: 'Listar especialidades activas con su duración' })
  @ApiOkResponse({
    schema: {
      example: [
        {
          id: '44444444-4444-4444-4444-444444444441',
          name: 'General Medicine',
          durationMinutes: 30,
          active: true,
        },
        {
          id: '44444444-4444-4444-4444-444444444442',
          name: 'Vaccination',
          durationMinutes: 15,
          active: true,
        },
      ],
    },
  })
  @ApiErrors({ 401: UNAUTHORIZED })
  findActive() {
    return this.specialtiesService.findActive();
  }

  @Get(':id')
  @Roles('owner', 'vet', 'reception', 'admin')
  @ApiOperation({ summary: 'Obtener una especialidad' })
  @ApiParam({ name: 'id', description: 'UUID de la especialidad.' })
  @ApiOkResponse({ description: 'La especialidad.', schema: { example: SPECIALTY_EXAMPLE } })
  @ApiErrors({ 400: INVALID_ID, 401: UNAUTHORIZED, 404: 'NOT_FOUND: la especialidad no existe.' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.specialtiesService.findById(id);
  }

  @Post()
  @Roles('reception', 'admin')
  @ApiOperation({ summary: 'Crear una especialidad', description: 'Roles: reception, admin.' })
  @ApiCreatedResponse({ description: 'Especialidad creada.', schema: { example: { ...SPECIALTY_EXAMPLE, name: 'Cardiology', durationMinutes: 45 } } })
  @ApiErrors({
    400: 'VALIDATION_ERROR: el nombre está vacío o la duración no está entre 5 y 480 minutos.',
    401: UNAUTHORIZED,
    403: FORBIDDEN_STAFF,
    409: 'CONFLICT: ya existe una especialidad con ese nombre.',
  })
  create(@Body() dto: CreateSpecialtyDto) {
    return this.specialtiesService.create(dto);
  }

  @Patch(':id')
  @Roles('reception', 'admin')
  @ApiOperation({ summary: 'Editar o reactivar una especialidad', description: 'Roles: reception, admin.' })
  @ApiParam({ name: 'id', description: 'UUID de la especialidad.' })
  @ApiOkResponse({ description: 'Especialidad actualizada.', schema: { example: { ...SPECIALTY_EXAMPLE, durationMinutes: 45 } } })
  @ApiErrors({
    400: INVALID_ID,
    401: UNAUTHORIZED,
    403: FORBIDDEN_STAFF,
    404: 'NOT_FOUND: la especialidad no existe.',
    409: 'CONFLICT: ya existe una especialidad con ese nombre.',
  })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSpecialtyDto) {
    return this.specialtiesService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles('reception', 'admin')
  @ApiOperation({ summary: 'Desactivar una especialidad (baja lógica)', description: 'Roles: reception, admin. No se borra: queda con active = false.' })
  @ApiParam({ name: 'id', description: 'UUID de la especialidad.' })
  @ApiNoContentResponse({ description: 'Especialidad desactivada.' })
  @ApiErrors({ 400: INVALID_ID, 401: UNAUTHORIZED, 403: FORBIDDEN_STAFF, 404: 'NOT_FOUND: la especialidad no existe.' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.specialtiesService.deactivate(id);
  }
}
