import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional, Matches } from 'class-validator';
import { UUID_FORMAT } from './create-cita.dto';

export const SUMMARY_GROUPS = ['day', 'week', 'month'] as const;
export type SummaryGroup = (typeof SUMMARY_GROUPS)[number];

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = '$property debe ser una fecha válida con formato AAAA-MM-DD';

/**
 * [L2] Query de GET /v1/scheduling/appointments/summary. Las fechas son días de la
 * clínica (sin hora) y filtran por el inicio de la cita.
 */
export class GetAppointmentsSummaryQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Solo las citas de este veterinario.' })
  @IsOptional()
  @Matches(UUID_FORMAT, { message: 'vetUserId debe ser un UUID valido' })
  vetUserId?: string;

  @ApiPropertyOptional({
    example: '2026-11-01',
    description: 'Desde este día (inclusive), en hora de la clínica.',
  })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_MESSAGE })
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  from?: string;

  @ApiPropertyOptional({
    example: '2026-11-30',
    description: 'Hasta este día (inclusive), en hora de la clínica.',
  })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_MESSAGE })
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  to?: string;

  @ApiPropertyOptional({
    enum: SUMMARY_GROUPS,
    default: 'day',
    description: 'Agrupación del detalle por período (la semana empieza el lunes).',
  })
  @IsOptional()
  @IsIn(SUMMARY_GROUPS)
  groupBy: SummaryGroup = 'day';
}
