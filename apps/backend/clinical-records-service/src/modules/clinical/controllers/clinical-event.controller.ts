import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiServiceUnavailableResponse,
} from '@nestjs/swagger';
import { ClinicalEventService } from '../services/clinical-event.service';
import {
  CreateClinicalEventDto,
  UpdateClinicalEventDto,
} from '../dto/create-clinical-event.dto';
import { GetCarnetQueryDto } from '../dto/get-carnet-query.dto';
import { GetClinicalHistoryQueryDto } from '../dto/get-clinical-history-query.dto';
import { GetTreatmentsQueryDto } from '../dto/get-treatments-query.dto';
import { TreatmentResponseDto } from '../dto/treatment-response.dto';
import { ClinicalEventEntity } from '../entities/clinical-event.entity';
import { CurrentUser } from '@app/shared/decorators/current-user.decorator';
import { Roles } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';

/** Tamaño de página del carnet cuando solo se envía `page`. */
const DEFAULT_CARNET_PAGE_SIZE = 10;

@Controller('v1/clinical')
@ApiTags('clinical-events')
@ApiBearerAuth()
@UseGuards(JwtHeadersGuard, RolesGuard)
export class ClinicalEventController {
  constructor(private readonly clinicalEventService: ClinicalEventService) {}

  @Post('events')
  @HttpCode(HttpStatus.CREATED)
  @Roles('vet')
  @ApiOperation({
    summary: 'Registrar un evento clínico',
    description:
      'Un veterinario puede incluir cero o más treatments con medication, dose, route, frequencyHours, startDate, durationDays e instructions.',
  })
  @ApiCreatedResponse({ description: 'Evento clínico creado.' })
  @ApiBadRequestResponse({ description: 'Datos obligatorios faltantes o inválidos.' })
  @ApiForbiddenResponse({ description: 'Solo veterinarios pueden registrar eventos.' })
  @ApiNotFoundResponse({ description: 'No existe la mascota indicada.' })
  @ApiServiceUnavailableResponse({ description: 'No se pudo verificar la mascota.' })
  @ApiUnauthorizedResponse({ description: 'Falta autenticación válida.' })
  async create(
    @Body() createClinicalEventDto: CreateClinicalEventDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ClinicalEventEntity> {
    return this.clinicalEventService.create(createClinicalEventDto, user.sub);
  }

  @Put('events/:id')
  @HttpCode(HttpStatus.OK)
  @Roles('vet', 'admin')
  @ApiOperation({
    summary: 'Editar un evento clínico',
    description:
      'Un veterinario puede incluir una lista de treatments para reemplazar la pauta vigente (los anteriores se marcan con active = false para conservar el histórico y sus dosis); una lista vacía desactiva los vigentes. Si se omite treatments, se conservan. Un administrador puede editar el evento, pero no definir tratamientos.',
  })
  @ApiParam({ name: 'id', description: 'UUID del evento clínico' })
  @ApiOkResponse({ description: 'Evento clínico actualizado.' })
  @ApiBadRequestResponse({ description: 'Datos inválidos o mascota modificada.' })
  @ApiForbiddenResponse({
    description:
      'Solo el veterinario autor o un administrador pueden editar; un administrador no puede definir tratamientos.',
  })
  @ApiNotFoundResponse({ description: 'No se encontró el evento clínico.' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateClinicalEventDto: UpdateClinicalEventDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<ClinicalEventEntity> {
    return this.clinicalEventService.update(
      id,
      updateClinicalEventDto,
      user,
    );
  }

  @Get('pets/:petId/carnet')
  @HttpCode(HttpStatus.OK)
  @Roles('owner', 'vet', 'reception', 'admin')
  @ApiOperation({ summary: 'Obtener carnet clínico de una mascota' })
  @ApiParam({ name: 'petId', description: 'UUID de la mascota' })
  @ApiOkResponse({
    description:
      'Eventos clínicos de la mascota, del más reciente al más antiguo. Con `page` o `limit` se devuelve solo esa ' +
      'página (mismo arreglo) y el total de eventos en el encabezado `X-Total-Count`.',
  })
  @ApiBadRequestResponse({ description: 'page o limit inválidos.' })
  @ApiForbiddenResponse({ description: 'El dueño no tiene acceso a esta mascota.' })
  async getCarnet(
    @Param('petId', ParseUUIDPipe) petId: string,
    @CurrentUser() user: JwtPayload,
    @Query() query: GetCarnetQueryDto = {},
    @Res({ passthrough: true }) res?: Response,
  ): Promise<ClinicalEventEntity[]> {
    if (query.page === undefined && query.limit === undefined) {
      return this.clinicalEventService.findByPetId(petId, user);
    }

    const { events, total } = await this.clinicalEventService.findCarnetPage(
      petId,
      user,
      query.page ?? 1,
      query.limit ?? DEFAULT_CARNET_PAGE_SIZE,
    );
    res?.setHeader('X-Total-Count', String(total));
    return events;
  }

  @Get('pets/:petId/treatments')
  @HttpCode(HttpStatus.OK)
  @Roles('owner', 'vet', 'reception', 'admin')
  @ApiOperation({
    summary: 'Consultar la pauta de tratamiento de una mascota',
    description:
      'Devuelve tratamientos activos por defecto. Usa all=true para incluir el histórico. El owner solo puede consultar sus propias mascotas.',
  })
  @ApiParam({ name: 'petId', description: 'UUID de la mascota' })
  @ApiQuery({
    name: 'all',
    required: false,
    type: Boolean,
    description:
      'Incluir tratamientos inactivos en el histórico. Por defecto solo se devuelven los activos.',
  })
  @ApiOkResponse({
    description: 'Tratamientos ordenados por fecha de inicio descendente.',
    type: TreatmentResponseDto,
    isArray: true,
  })
  @ApiBadRequestResponse({ description: 'UUID o valor del filtro all inválido.' })
  @ApiForbiddenResponse({
    description: 'El dueño solo puede consultar los tratamientos de sus mascotas.',
  })
  @ApiUnauthorizedResponse({ description: 'Falta autenticación válida.' })
  async getTreatments(
    @Param('petId', ParseUUIDPipe) petId: string,
    @CurrentUser() user: JwtPayload,
    @Query() query: GetTreatmentsQueryDto,
  ) {
    return this.clinicalEventService.findTreatmentsByPetId(
      petId,
      user,
      query.all === true,
    );
  }

  @Get('pets/:petId/history')
  @HttpCode(HttpStatus.OK)
  @Roles('vet', 'reception', 'admin')
  @ApiOperation({ summary: 'Obtener historial clínico paginado' })
  @ApiParam({ name: 'petId', description: 'UUID de la mascota' })
  @ApiOkResponse({ description: 'Eventos clínicos y metadatos de paginación.' })
  @ApiForbiddenResponse({ description: 'Rol sin permiso para consultar el historial.' })
  async getHistory(
    @Param('petId', ParseUUIDPipe) petId: string,
    @Query() query: GetClinicalHistoryQueryDto,
  ) {
    return this.clinicalEventService.findHistoryByPetId(petId, query);
  }
}