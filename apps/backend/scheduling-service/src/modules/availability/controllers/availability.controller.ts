import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { AvailabilityBlockDto } from '../dto/availability-block.dto';
import { GetAvailabilityQueryDto } from '../dto/get-availability-query.dto';
import { AvailabilityService } from '../services/availability.service';
import { ApiErrors, UNAUTHORIZED } from '../../../swagger/api-errors';

@ApiTags('scheduling')
@ApiBearerAuth()
@Controller('v1/scheduling/availability')
@UseGuards(JwtHeadersGuard, RolesGuard)
export class AvailabilityController {
  constructor(private readonly availabilityService: AvailabilityService) {}

  @Get()
  @Roles('owner', 'vet', 'reception', 'admin')
  @ApiOperation({
    summary: 'Bloques libres de un veterinario para una especialidad',
    description:
      'Rango máximo de 30 días. 422 si el veterinario está inactivo o no atiende la especialidad.',
  })
  @ApiOkResponse({ type: [AvailabilityBlockDto], description: 'Bloques libres, ordenados por hora. Vacío si no queda ninguno.' })
  @ApiErrors({
    400: 'VALIDATION_ERROR: faltan o tienen mal formato vetId, specialtyId, from o to; `to` es anterior a `from`; o el rango supera 30 días.',
    401: UNAUTHORIZED,
    404: 'NOT_FOUND: el veterinario no existe.',
    422: 'UNPROCESSABLE_ENTITY: el veterinario está inactivo o no atiende esa especialidad (BR-4).',
    503: 'SERVICE_UNAVAILABLE: el catálogo no responde, no se puede obtener la duración del bloque.',
  })

  findFreeBlocks(@Query() query: GetAvailabilityQueryDto) {
    return this.availabilityService.findFreeBlocks(query);
  }
}
