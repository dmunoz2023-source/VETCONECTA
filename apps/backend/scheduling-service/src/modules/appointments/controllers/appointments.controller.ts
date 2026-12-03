import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ERROR_RESPONSE_SCHEMA } from '@app/shared/swagger/error-response.schema';
import { CurrentUser } from '@app/shared/decorators/current-user.decorator';
import { Roles } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { AppointmentsService } from '../services/appointments.service';
import { GetCitasQueryDto } from '../dto/get-citas-query.dto';
import { ListAppointmentsQueryDto } from '../dto/list-appointments-query.dto';
import { CreateCitaDto } from '../dto/create-cita.dto';
import { UpdateEstadoDto } from '../dto/update-estado.dto';

/**
 * [C3] GET /v1/scheduling/appointments/me — el dueño consulta sus propias citas agendadas,
 * historicas y canceladas (FR-3, BR-8). Requiere las cabeceras del
 * Gateway (JwtHeadersGuard) y esta reservado al rol owner (RolesGuard).
 */
@ApiTags('appointments')
@Controller('v1/scheduling/appointments')
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  /** [FIX-M1] GET /v1/scheduling/appointments: todas las citas registradas, para la agenda del panel (FR-9). */
  @Get()
  @UseGuards(JwtHeadersGuard, RolesGuard)
  @Roles('vet', 'reception', 'admin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Listar citas de la agenda',
    description:
      'Solo vet, reception y admin. Filtros opcionales por veterinario, especialidad, estado y rango [from, to). ' +
      'Devuelve como máximo 500 citas, de la más reciente a la más antigua.',
  })
  @ApiOkResponse({ description: 'Listado de citas en { data }.' })
  @ApiBadRequestResponse({ description: 'VALIDATION_ERROR: filtro con formato inválido.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED: falta el token o expiró.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiForbiddenResponse({ description: 'FORBIDDEN: el rol no es vet, reception ni admin.', schema: ERROR_RESPONSE_SCHEMA })
  async findAll(@Query() query: ListAppointmentsQueryDto) {
    return this.appointmentsService.findAll(query);
  }

  @Get('me')
  @UseGuards(JwtHeadersGuard, RolesGuard)
  @Roles('owner')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Listar mis citas',
    description:
      'Solo owner. Devuelve las citas del dueño autenticado (agendadas, históricas y ' +
      'canceladas), con filtro opcional por estado y paginación (FR-3, BR-8). Cada cita ' +
      'incluye `rated`: true si ya fue calificada (K2), para que la app oculte el botón de calificar.',
  })
  @ApiOkResponse({ description: 'Listado de citas del dueño; cada cita trae el campo booleano `rated`.' })
  @ApiBadRequestResponse({ description: 'VALIDATION_ERROR: filtros o paginación inválidos.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED: falta el token o expiró.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiForbiddenResponse({ description: 'FORBIDDEN: el rol no es owner o no tiene client_id (BR-8, BR-14).', schema: ERROR_RESPONSE_SCHEMA })
  async getMyCitas(@CurrentUser() user: JwtPayload, @Query() query: GetCitasQueryDto) {
    return this.appointmentsService.findMyCitas(user.clientId, query);
  }

  /**
   * [G2] POST /v1/scheduling/appointments — reserva una hora (FR-3, BR-5). El dueño solo puede
   * reservar para sus mascotas (BR-8); recepcion y admin para cualquiera.
   */
  @Post()
  @UseGuards(JwtHeadersGuard, RolesGuard)
  @Roles('owner', 'reception', 'admin')
  async create(@CurrentUser() user: JwtPayload, @Body() dto: CreateCitaDto) {
    return this.appointmentsService.create(user, dto);
  }

  /** [G2] PATCH /v1/scheduling/appointments/:id/cancel — cancela y libera el horario. */
  @Patch(':id/cancel')
  @UseGuards(JwtHeadersGuard, RolesGuard)
  @Roles('owner', 'reception', 'admin')
  async cancel(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.appointmentsService.cancel(user, id);
  }

  /** [G2] PATCH /v1/scheduling/appointments/:id/status — marca la cita como atendida o inasistente. */
  @Patch(':id/status')
  @UseGuards(JwtHeadersGuard, RolesGuard)
  @Roles('vet', 'reception', 'admin')
  async updateStatus(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEstadoDto,
  ) {
    return this.appointmentsService.updateStatus(user, id, dto.status);
  }
}
