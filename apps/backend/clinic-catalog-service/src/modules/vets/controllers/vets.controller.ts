import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { GetVetsQueryDto } from '../dto/get-vets-query.dto';
import { VetsService } from '../services/vets.service';
import { ApiErrors, UNAUTHORIZED } from '../../../swagger/api-errors';

/** [G1] Alimenta el paso de elegir veterinario al reservar (UC-03). */
@ApiTags('catalog')
@ApiBearerAuth()
@Controller('v1/catalog/vets')
@UseGuards(JwtHeadersGuard, RolesGuard)
export class VetsController {
  constructor(private readonly vetsService: VetsService) {}

  @Get()
  @Roles('owner', 'vet', 'reception', 'admin')
  @ApiOperation({ summary: 'Listar veterinarios activos, filtrables por especialidad' })
  @ApiOkResponse({
    schema: {
      example: [
        {
          userId: '55555555-5555-5555-5555-555555555551',
          firstName: 'Vet',
          lastName: 'One',
          professionalLicense: 'MV-0001',
          photoUrl: null,
          active: true,
        },
      ],
    },
  })
  @ApiErrors({ 400: 'VALIDATION_ERROR: specialtyId no tiene formato UUID.', 401: UNAUTHORIZED })
  findActive(@Query() query: GetVetsQueryDto) {
    return this.vetsService.findActive(query.specialtyId);
  }
}
