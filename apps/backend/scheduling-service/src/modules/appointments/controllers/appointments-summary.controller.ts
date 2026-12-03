import { Controller, Get, Query, UseGuards } from '@nestjs/common';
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
import { Roles } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { GetAppointmentsSummaryQueryDto } from '../dto/get-appointments-summary-query.dto';
import { AppointmentsSummaryService } from '../services/appointments-summary.service';

/**
 * [L2] Métricas operativas del panel de reportes. Va en un controlador aparte para
 * no mezclar los reportes con la reserva y la cancelación de citas.
 */
@ApiTags('appointments')
@ApiBearerAuth()
@Controller('v1/scheduling/appointments')
@UseGuards(JwtHeadersGuard, RolesGuard)
export class AppointmentsSummaryController {
  constructor(private readonly summaryService: AppointmentsSummaryService) {}

  @Get('summary')
  @Roles('admin')
  @ApiOperation({
    summary: 'Resumen de citas por estado',
    description:
      'Solo admin (panel de reportes). Cuenta las citas por estado según su hora de inicio en la ' +
      'zona de la clínica: totales del rango, detalle por día, semana o mes y detalle por ' +
      'especialidad. `booked` incluye las reservadas y las confirmadas. En byPeriod solo vienen ' +
      'los períodos con citas.',
  })
  @ApiOkResponse({
    description: 'Totales, detalle por período y detalle por especialidad.',
    schema: {
      example: {
        groupBy: 'month',
        totals: { total: 4, booked: 1, completed: 2, cancelled: 1, noShow: 0 },
        byPeriod: [
          { period: '2026-11-01', total: 4, booked: 1, completed: 2, cancelled: 1, noShow: 0 },
        ],
        bySpecialty: [
          {
            specialtyId: '44444444-4444-4444-4444-444444444441',
            total: 4,
            booked: 1,
            completed: 2,
            cancelled: 1,
            noShow: 0,
          },
        ],
      },
    },
  })
  @ApiBadRequestResponse({ description: 'VALIDATION_ERROR: filtros inválidos o from posterior a to.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED: falta el token o expiró.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiForbiddenResponse({ description: 'ACCESS_DENIED: el rol no es admin (BR-14).', schema: ERROR_RESPONSE_SCHEMA })
  summarize(@Query() query: GetAppointmentsSummaryQueryDto) {
    return this.summaryService.summarize(query);
  }
}
