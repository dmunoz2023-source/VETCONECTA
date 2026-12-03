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
  Query,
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
import { BLOCK_EXAMPLE, BLOCK_WITH_APPOINTMENTS_EXAMPLE } from '../../../swagger/examples';
import { CurrentUser } from '@app/shared/decorators/current-user.decorator';
import { Roles } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { CreateVetBlockDto } from '../dto/create-vet-block.dto';
import { GetVetBlocksQueryDto } from '../dto/get-vet-blocks-query.dto';
import { UpdateVetBlockDto } from '../dto/update-vet-block.dto';
import { VetBlocksService } from '../services/vet-blocks.service';

/** [G3] Bloqueos de agenda de un veterinario. Solo recepción y admin. */
@ApiTags('scheduling')
@ApiBearerAuth()
@Controller('v1/scheduling/vets/:vetId/blocks')
@UseGuards(JwtHeadersGuard, RolesGuard)
@Roles('reception', 'admin')
export class VetBlocksController {
  constructor(private readonly blocksService: VetBlocksService) {}

  @Get()
  @ApiOperation({ summary: 'Listar bloqueos, con filtro opcional por fechas', description: 'Roles: reception, admin. Vacaciones, feriados y otros bloqueos, de la fecha más próxima a la más lejana.' })
  @ApiParam({ name: 'vetId', description: 'Id de usuario del veterinario.' })
  @ApiOkResponse({ description: 'Bloqueos del veterinario.', schema: { example: [BLOCK_EXAMPLE] } })
  @ApiErrors({ 400: INVALID_ID + ' Fechas con formato AAAA-MM-DD.', 401: UNAUTHORIZED, 403: FORBIDDEN_STAFF })
  findAll(@Param('vetId', ParseUUIDPipe) vetId: string, @Query() query: GetVetBlocksQueryDto) {
    return this.blocksService.findByVet(vetId, query.from, query.to);
  }

  @Post()
  @ApiOperation({
    summary: 'Crear un bloqueo',
    description: 'Roles: reception, admin. Si cae sobre citas vigentes, las devuelve en affectedAppointments como advertencia.',
  })
  @ApiParam({ name: 'vetId', description: 'Id de usuario del veterinario.' })
  @ApiCreatedResponse({ description: 'Bloqueo creado y citas afectadas.', schema: { example: BLOCK_WITH_APPOINTMENTS_EXAMPLE } })
  @ApiErrors({
    400: INVALID_ID + ' Las horas van juntas y la de fin mayor a la de inicio; con motivo other, notes es obligatorio.',
    401: UNAUTHORIZED,
    403: FORBIDDEN_STAFF,
    404: 'NOT_FOUND: el veterinario no existe.',
    422: 'UNPROCESSABLE_ENTITY: el veterinario está inactivo.',
  })
  create(
    @Param('vetId', ParseUUIDPipe) vetId: string,
    @Body() dto: CreateVetBlockDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.blocksService.create(vetId, dto, user.sub);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Editar un bloqueo; devuelve las citas afectadas', description: 'Roles: reception, admin.' })
  @ApiParam({ name: 'vetId', description: 'Id de usuario del veterinario.' })
  @ApiParam({ name: 'id', description: 'UUID del bloqueo.' })
  @ApiOkResponse({ description: 'Bloqueo actualizado y citas afectadas.', schema: { example: BLOCK_WITH_APPOINTMENTS_EXAMPLE } })
  @ApiErrors({
    400: INVALID_ID + ' Las horas van juntas y la de fin mayor a la de inicio; con motivo other, notes es obligatorio.',
    401: UNAUTHORIZED,
    403: FORBIDDEN_STAFF,
    404: 'NOT_FOUND: el bloqueo no existe.',
  })
  update(
    @Param('vetId', ParseUUIDPipe) vetId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVetBlockDto,
  ) {
    return this.blocksService.update(vetId, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Eliminar un bloqueo', description: 'Roles: reception, admin.' })
  @ApiParam({ name: 'vetId', description: 'Id de usuario del veterinario.' })
  @ApiParam({ name: 'id', description: 'UUID del bloqueo.' })
  @ApiNoContentResponse({ description: 'Bloqueo eliminado.' })
  @ApiErrors({ 400: INVALID_ID, 401: UNAUTHORIZED, 403: FORBIDDEN_STAFF, 404: 'NOT_FOUND: el bloqueo no existe.' })
  remove(@Param('vetId', ParseUUIDPipe) vetId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.blocksService.remove(vetId, id);
  }
}
