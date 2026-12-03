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
import { SCHEDULE_EXAMPLE } from '../../../swagger/examples';
import { Roles } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { CreateVetScheduleDto } from '../dto/create-vet-schedule.dto';
import { UpdateVetScheduleDto } from '../dto/update-vet-schedule.dto';
import { VetSchedulesService } from '../services/vet-schedules.service';

/** [G3] Horario semanal de un veterinario. Solo recepción y admin. */
@ApiTags('scheduling')
@ApiBearerAuth()
@Controller('v1/scheduling/vets/:vetId/schedules')
@UseGuards(JwtHeadersGuard, RolesGuard)
@Roles('reception', 'admin')
export class VetSchedulesController {
  constructor(private readonly schedulesService: VetSchedulesService) {}

  @Get()
  @ApiOperation({ summary: 'Listar el horario semanal de un veterinario', description: 'Roles: reception, admin. Un turno por fila: día de la semana (0 = domingo) y hora de inicio y fin.' })
  @ApiParam({ name: 'vetId', description: 'Id de usuario del veterinario.' })
  @ApiOkResponse({ description: 'Turnos del veterinario, por día y hora.', schema: { example: [SCHEDULE_EXAMPLE] } })
  @ApiErrors({ 400: INVALID_ID, 401: UNAUTHORIZED, 403: FORBIDDEN_STAFF, 404: 'NOT_FOUND: el veterinario no existe.' })
  findAll(@Param('vetId', ParseUUIDPipe) vetId: string) {
    return this.schedulesService.findByVet(vetId);
  }

  @Post()
  @ApiOperation({ summary: 'Agregar un turno; 409 si se solapa con otro', description: 'Roles: reception, admin.' })
  @ApiParam({ name: 'vetId', description: 'Id de usuario del veterinario.' })
  @ApiCreatedResponse({ description: 'Turno creado.', schema: { example: SCHEDULE_EXAMPLE } })
  @ApiErrors({
    400: INVALID_ID + ' La hora de fin debe ser mayor a la de inicio.',
    401: UNAUTHORIZED,
    403: FORBIDDEN_STAFF,
    404: 'NOT_FOUND: el veterinario no existe.',
    409: 'CONFLICT: el turno se solapa con otro del mismo día.',
    422: 'UNPROCESSABLE_ENTITY: el veterinario está inactivo.',
  })
  create(@Param('vetId', ParseUUIDPipe) vetId: string, @Body() dto: CreateVetScheduleDto) {
    return this.schedulesService.create(vetId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Editar un turno; 409 si se solapa con otro', description: 'Roles: reception, admin.' })
  @ApiParam({ name: 'vetId', description: 'Id de usuario del veterinario.' })
  @ApiParam({ name: 'id', description: 'UUID del turno.' })
  @ApiOkResponse({ description: 'Turno actualizado.', schema: { example: { ...SCHEDULE_EXAMPLE, endTime: '14:00' } } })
  @ApiErrors({
    400: INVALID_ID + ' La hora de fin debe ser mayor a la de inicio.',
    401: UNAUTHORIZED,
    403: FORBIDDEN_STAFF,
    404: 'NOT_FOUND: el turno no existe.',
    409: 'CONFLICT: el turno se solapa con otro del mismo día.',
  })
  update(
    @Param('vetId', ParseUUIDPipe) vetId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVetScheduleDto,
  ) {
    return this.schedulesService.update(vetId, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Eliminar un turno', description: 'Roles: reception, admin. Borra el turno; las citas ya reservadas no se tocan.' })
  @ApiParam({ name: 'vetId', description: 'Id de usuario del veterinario.' })
  @ApiParam({ name: 'id', description: 'UUID del turno.' })
  @ApiNoContentResponse({ description: 'Turno eliminado.' })
  @ApiErrors({ 400: INVALID_ID, 401: UNAUTHORIZED, 403: FORBIDDEN_STAFF, 404: 'NOT_FOUND: el turno no existe.' })
  remove(@Param('vetId', ParseUUIDPipe) vetId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.schedulesService.remove(vetId, id);
  }
}
