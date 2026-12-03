import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, MoreThan, Repository } from 'typeorm';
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
