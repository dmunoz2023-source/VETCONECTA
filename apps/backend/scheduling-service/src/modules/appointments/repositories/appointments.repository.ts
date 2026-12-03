import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, MoreThan, Repository, SelectQueryBuilder } from 'typeorm';
import { CLINIC_TIME_ZONE } from '../../schedules/utils/clinic-time';
import { SummaryGroup } from '../dto/get-appointments-summary-query.dto';
import { Appointment, AppointmentStatus } from '../entities/appointment.entity';
import { Rating } from '../entities/rating.entity';

/** [K2] Cita del listado del dueño, con la marca de si ya fue calificada. */
export type AppointmentWithRated = Appointment & { rated: boolean };

export interface FindByClientOptions {
  status?: AppointmentStatus[];
  page: number;
  limit: number;
}

/** [FIX-M1] Tope de filas de GET /v1/scheduling/appointments, para que la respuesta no crezca sin límite. */
export const MAX_AGENDA_APPOINTMENTS = 500;

/** [FIX-M1] Filtros de la agenda del panel; todos opcionales. */
export interface FindAllOptions {
  vetUserId?: string;
  specialtyId?: string;
  status?: AppointmentStatus[];
  /** Inicio del rango (inclusivo). */
  from?: Date;
  /** Fin del rango (exclusivo). */
  toExclusive?: Date;
}

/** [L2] Filtros del resumen; `from` y `to` son días 'AAAA-MM-DD' de la clínica (inclusive). */
export interface SummaryFilters {
  vetUserId?: string;
  from?: string;
  to?: string;
}

/** [L2] Citas por estado. `booked` agrupa las reservadas y las confirmadas. */
export interface StatusCounts {
  total: number;
  booked: number;
  completed: number;
  cancelled: number;
  noShow: number;
}

export type PeriodCounts = StatusCounts & { period: string };
export type SpecialtyCounts = StatusCounts & { specialtyId: string };

const STATUS_COUNTS: Record<keyof StatusCounts, string> = {
  total: 'COUNT(*)',
  booked: "COUNT(*) FILTER (WHERE a.status IN ('booked', 'confirmed'))",
  completed: "COUNT(*) FILTER (WHERE a.status = 'completed')",
  cancelled: "COUNT(*) FILTER (WHERE a.status = 'cancelled')",
  noShow: "COUNT(*) FILTER (WHERE a.status = 'no_show')",
};

export interface FindPastByPetOptions {
  /** Inicio del rango (inclusivo). */
  from?: Date;
  /** Fin del rango (exclusivo). */
  toExclusive?: Date;
  /** Instante de referencia: solo cuentan las citas que empezaron antes. */
  now: Date;
}

/**
 * [A3] Repositorio tipado de scheduling.appointments. `findByClient` queda
 * listo para que la tarea C3 (GET /citas) lo use directamente: filtra por
 * client_id (UUID plano, sin relación a clients_pets) y por estado,
 * ordenado por fecha, con paginación.
 */
@Injectable()
export class AppointmentsRepository {
  constructor(
    @InjectRepository(Appointment)
    private readonly repo: Repository<Appointment>,
  ) {}

  findById(id: string): Promise<Appointment | null> {
    return this.repo.findOne({ where: { id }, relations: ['slot'] });
  }

  /**
   * [FIX-M1] Citas de la agenda del panel, de la más reciente a la más antigua.
   * Cada filtro es opcional; el resultado nunca pasa de MAX_AGENDA_APPOINTMENTS filas.
   */
  findAll({ vetUserId, specialtyId, status, from, toExclusive }: FindAllOptions = {}): Promise<Appointment[]> {
    const qb = this.repo
      .createQueryBuilder('appointment')
      .orderBy('appointment.startTime', 'DESC')
      .addOrderBy('appointment.id', 'DESC')
      .take(MAX_AGENDA_APPOINTMENTS);

    if (vetUserId) {
      qb.andWhere('appointment.vetUserId = :vetUserId', { vetUserId });
    }
    if (specialtyId) {
      qb.andWhere('appointment.specialtyId = :specialtyId', { specialtyId });
    }
    if (status && status.length > 0) {
      qb.andWhere('appointment.status IN (:...status)', { status });
    }
    if (from) {
      qb.andWhere('appointment.startTime >= :from', { from });
    }
    if (toExclusive) {
      qb.andWhere('appointment.startTime < :toExclusive', { toExclusive });
    }

    return qb.getMany();
  }

  /** [G3] Citas vigentes del veterinario que se cruzan con el rango [from, to). */
  findActiveByVetBetween(vetUserId: string, from: Date, to: Date): Promise<Appointment[]> {
    return this.repo.find({
      where: {
        vetUserId,
        status: In(['booked', 'confirmed']),
        startTime: LessThan(to),
        endTime: MoreThan(from),
      },
      order: { startTime: 'ASC' },
    });
  }

  async findByClient(
    clientId: string,
    { status, page, limit }: FindByClientOptions,
  ): Promise<[AppointmentWithRated[], number]> {
    const qb = this.repo
      .createQueryBuilder('appointment')
      .where('appointment.clientId = :clientId', { clientId })
      .orderBy('appointment.startTime', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (status && status.length > 0) {
      qb.andWhere('appointment.status IN (:...status)', { status });
    }

    const [items, total] = await qb.getManyAndCount();
    return [await this.markRated(items), total];
  }

  /**
   * [L2] Citas por estado en cada período (día, semana desde el lunes o mes), según la hora
   * de inicio en la zona de la clínica. `period` es el primer día del período.
   * Solo vienen los períodos que tienen citas.
   */
  countByPeriod(filters: SummaryFilters, groupBy: SummaryGroup): Promise<PeriodCounts[]> {
    const period = "to_char(date_trunc(:unit, a.startTime AT TIME ZONE :timeZone), 'YYYY-MM-DD')";
    return this.countByStatus<PeriodCounts>(
      this.summaryQuery(filters)
        .select(period, 'period')
        .setParameter('unit', groupBy)
        .groupBy('period')
        .orderBy('period', 'ASC'),
    );
  }

  /** [L2] Citas por estado en cada especialidad, de la que tiene más citas a la que tiene menos. */
  countBySpecialty(filters: SummaryFilters): Promise<SpecialtyCounts[]> {
    return this.countByStatus<SpecialtyCounts>(
      this.summaryQuery(filters)
        .select('a.specialtyId', 'specialtyId')
        .groupBy('a.specialtyId')
        .orderBy('COUNT(*)', 'DESC')
        .addOrderBy('a.specialtyId', 'ASC'),
    );
  }

  private summaryQuery({ vetUserId, from, to }: SummaryFilters): SelectQueryBuilder<Appointment> {
    const qb = this.repo.createQueryBuilder('a').setParameter('timeZone', CLINIC_TIME_ZONE);

    if (vetUserId) {
      qb.andWhere('a.vetUserId = :vetUserId', { vetUserId });
    }
    // La medianoche de la clínica la calcula PostgreSQL, así respeta el cambio de hora.
    if (from) {
      qb.andWhere('a.startTime >= (CAST(:from AS timestamp) AT TIME ZONE :timeZone)', { from });
    }
    if (to) {
      qb.andWhere(
        'a.startTime < (CAST(CAST(:to AS date) + 1 AS timestamp) AT TIME ZONE :timeZone)',
        { to },
      );
    }
    return qb;
  }

  /** [L2] Agrega las columnas por estado y convierte a número (COUNT llega como texto). */
  private async countByStatus<T extends StatusCounts>(
    qb: SelectQueryBuilder<Appointment>,
  ): Promise<T[]> {
    const keys = Object.keys(STATUS_COUNTS) as (keyof StatusCounts)[];
    keys.forEach((key) => qb.addSelect(STATUS_COUNTS[key], key));
    const rows = await qb.getRawMany<Record<string, string>>();

    return rows.map((row) => {
      const counts = Object.fromEntries(keys.map((key) => [key, Number(row[key])]));
      return { ...row, ...counts } as unknown as T;
    });
  }

  /** [K2] Agrega `rated` (true si la cita ya tiene calificación) con una sola consulta por página. */
  private async markRated(items: Appointment[]): Promise<AppointmentWithRated[]> {
    if (items.length === 0) {
      return [];
    }
    const ratings = await this.repo.manager.getRepository(Rating).find({
      select: { appointmentId: true },
      where: { appointmentId: In(items.map((item) => item.id)) },
    });
    const rated = new Set(ratings.map((rating) => rating.appointmentId));
    return items.map((item) => Object.assign(item, { rated: rated.has(item.id) }));
  }

  /**
   * [F3] Citas pasadas de una mascota (inicio anterior a `now`), de la más reciente
   * a la más antigua y con cualquier estado. `from` es inclusivo y `toExclusive` exclusivo.
   */
  findPastByPet(petId: string, { from, toExclusive, now }: FindPastByPetOptions): Promise<Appointment[]> {
    const qb = this.repo
      .createQueryBuilder('appointment')
      .where('appointment.petId = :petId', { petId })
      .andWhere('appointment.startTime < :now', { now })
      .orderBy('appointment.startTime', 'DESC')
      .addOrderBy('appointment.id', 'DESC');

    if (from) {
      qb.andWhere('appointment.startTime >= :from', { from });
    }
    if (toExclusive) {
      qb.andWhere('appointment.startTime < :toExclusive', { toExclusive });
    }

    return qb.getMany();
  }
}
