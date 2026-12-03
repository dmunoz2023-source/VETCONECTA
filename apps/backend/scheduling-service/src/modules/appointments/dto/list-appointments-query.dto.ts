import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsArray, IsIn, IsISO8601, IsOptional, Matches } from 'class-validator';
import { AppointmentStatus } from '../entities/appointment.entity';
import { UUID_FORMAT } from './create-cita.dto';

const VALID_STATUSES: AppointmentStatus[] = ['booked', 'confirmed', 'completed', 'cancelled', 'no_show'];

/**
 * [FIX-M1] Query params de GET /v1/scheduling/appointments (agenda del panel).
 *
 * Todos son opcionales. `from` es inclusivo y `to` exclusivo, ambos ISO 8601 con
 * zona horaria, y se comparan contra el inicio de la cita. `status` llega separado
 * por comas, igual que en GET /appointments/me.
 */
export class ListAppointmentsQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Solo citas de este veterinario.' })
  @IsOptional()
  @Matches(UUID_FORMAT, { message: 'vetId debe ser un UUID válido' })
  vetId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Solo citas de esta especialidad.' })
  @IsOptional()
  @Matches(UUID_FORMAT, { message: 'specialtyId debe ser un UUID válido' })
  specialtyId?: string;

  @ApiPropertyOptional({
    type: [String],
    enum: VALID_STATUSES,
    isArray: true,
    example: 'booked,confirmed',
    description: 'Estado(s) de la cita, separados por coma.',
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.split(',').map((v) => v.trim()) : value))
  @IsArray()
  @IsIn(VALID_STATUSES, { each: true })
  status?: AppointmentStatus[];

  @ApiPropertyOptional({ description: 'Inicio del rango (inclusivo), ISO 8601.', example: '2026-12-01T00:00:00-03:00' })
  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'from debe ser una fecha y hora ISO 8601' })
  from?: string;

  @ApiPropertyOptional({ description: 'Fin del rango (exclusivo), ISO 8601.', example: '2026-12-08T00:00:00-03:00' })
  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'to debe ser una fecha y hora ISO 8601' })
  to?: string;
}
