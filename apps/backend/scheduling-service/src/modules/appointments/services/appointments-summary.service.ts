import { BadRequestException, Injectable } from '@nestjs/common';
import { GetAppointmentsSummaryQueryDto, SummaryGroup } from '../dto/get-appointments-summary-query.dto';
import {
  AppointmentsRepository,
  PeriodCounts,
  SpecialtyCounts,
  StatusCounts,
} from '../repositories/appointments.repository';

export interface AppointmentsSummary {
  groupBy: SummaryGroup;
  /** Totales del rango filtrado. */
  totals: StatusCounts;
  byPeriod: PeriodCounts[];
  bySpecialty: SpecialtyCounts[];
}

/**
 * [L2] Métricas operativas del panel de reportes: citas por estado en el rango
 * filtrado, por período y por especialidad.
 */
@Injectable()
export class AppointmentsSummaryService {
  constructor(private readonly appointments: AppointmentsRepository) {}

  async summarize({ vetUserId, from, to, groupBy }: GetAppointmentsSummaryQueryDto): Promise<AppointmentsSummary> {
    // Ambas fechas son 'AAAA-MM-DD', así que se pueden comparar como texto.
    if (from && to && from > to) {
      throw new BadRequestException('from no puede ser posterior a to.');
    }

    const filters = { vetUserId, from, to };
    const [byPeriod, bySpecialty] = await Promise.all([
      this.appointments.countByPeriod(filters, groupBy),
      this.appointments.countBySpecialty(filters),
    ]);

    // Toda cita tiene especialidad, así que la suma por especialidad es el total.
    const totals = bySpecialty.reduce<StatusCounts>(
      (sum, row) => ({
        total: sum.total + row.total,
        booked: sum.booked + row.booked,
        completed: sum.completed + row.completed,
        cancelled: sum.cancelled + row.cancelled,
        noShow: sum.noShow + row.noShow,
      }),
      { total: 0, booked: 0, completed: 0, cancelled: 0, noShow: 0 },
    );

    return { groupBy, totals, byPeriod, bySpecialty };
  }
}
