import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { AuditQueryDto } from '../dto/audit-query.dto';
import { ClinicalAuditRepository } from '../repositories/clinical-audit.repository';

/** [K4] Auditoría (BR-9): solo lectura y solo para admin. No hay rutas para editar ni borrar. */
@ApiTags('audit')
@ApiBearerAuth()
@Controller('v1/clinical/audit')
@UseGuards(JwtHeadersGuard, RolesGuard)
export class AuditController {
  constructor(private readonly auditLog: ClinicalAuditRepository) {}

  @Get()
  @Roles('admin')
  @ApiOperation({ summary: 'Consultar la auditoría', description: 'Filtros por usuario, acción y fecha.' })
  @ApiOkResponse({ description: 'Registros paginados, del más reciente al más antiguo.' })
  @ApiForbiddenResponse({ description: 'El rol no es admin.' })
  async search(@Query() query: AuditQueryDto) {
    const [data, total] = await this.auditLog.search({
      userId: query.userId,
      action: query.action,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to.length === 10 ? `${query.to}T23:59:59.999Z` : query.to) : undefined,
      page: query.page,
      limit: query.limit,
    });
    return { data, meta: { total, page: query.page, limit: query.limit } };
  }
}
