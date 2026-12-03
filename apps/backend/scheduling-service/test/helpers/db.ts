import { DataSource } from 'typeorm';
import { dayOfWeek } from '../../src/modules/schedules/utils/clinic-time';

/** Deja vacias las tablas de scheduling entre pruebas. */
export async function resetDatabase(dataSource: DataSource): Promise<void> {
  await dataSource.query(
    `TRUNCATE scheduling.ratings, scheduling.audit_log, scheduling.appointments,
             scheduling.availability_slots, scheduling.vet_schedules, scheduling.vet_blocks`,
  );
}

/** Turno semanal del veterinario para el dia de la semana de `date` (hora de la clinica). */
export async function seedShift(
  dataSource: DataSource,
  vetUserId: string,
  date: string,
  start: string,
  end: string,
): Promise<void> {
  await dataSource.query(
    `INSERT INTO scheduling.vet_schedules (vet_user_id, day_of_week, start_time, end_time)
     VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
    [vetUserId, dayOfWeek(date), start, end],
  );
}

/** El mismo turno los siete dias de la semana. */
export async function seedWeek(
  dataSource: DataSource,
  vetUserId: string,
  start: string,
  end: string,
): Promise<void> {
  // Siete fechas consecutivas cualesquiera: cubren todos los dias de la semana.
  for (let day = 1; day <= 7; day++) {
    await seedShift(dataSource, vetUserId, `2030-01-0${day}`, start, end);
  }
}

/** Bloqueo de agenda en una fecha; sin horas cubre el dia completo. */
export async function seedBlock(
  dataSource: DataSource,
  vetUserId: string,
  date: string,
  start: string | null = null,
  end: string | null = null,
): Promise<void> {
  await dataSource.query(
    `INSERT INTO scheduling.vet_blocks (vet_user_id, block_date, start_time, end_time, reason)
     VALUES ($1, $2, $3, $4, 'holiday')`,
    [vetUserId, date, start, end],
  );
}

/** Cita ya reservada insertada directamente, para casos que los turnos no permiten crear. */
export async function insertBookedAppointment(
  dataSource: DataSource,
  vetUserId: string,
  specialtyId: string,
  start: Date,
  end: Date,
): Promise<void> {
  await dataSource.query(
    `INSERT INTO scheduling.appointments
       (pet_id, client_id, vet_user_id, specialty_id, start_time, end_time, status)
     VALUES (gen_random_uuid(), gen_random_uuid(), $1, $2, $3, $4, 'booked')`,
    [vetUserId, specialtyId, start, end],
  );
}

/** Cuantas citas activas (booked/confirmed) tiene un veterinario a una hora de inicio. */
export async function countActiveAppointments(
  dataSource: DataSource,
  vetUserId: string,
  start: Date,
): Promise<number> {
  const rows = await dataSource.query(
    `SELECT count(*)::int AS total FROM scheduling.appointments
     WHERE vet_user_id = $1 AND start_time = $2 AND status IN ('booked', 'confirmed')`,
    [vetUserId, start],
  );
  return rows[0].total as number;
}

/** Todas las citas activas de un veterinario (para revisar solapamientos). */
export async function countAllActive(dataSource: DataSource, vetUserId: string): Promise<number> {
  const rows = await dataSource.query(
    `SELECT count(*)::int AS total FROM scheduling.appointments
     WHERE vet_user_id = $1 AND status IN ('booked', 'confirmed')`,
    [vetUserId],
  );
  return rows[0].total as number;
}

export interface AppointmentSeed {
  petId: string;
  clientId: string;
  vetUserId: string;
  specialtyId: string;
  start: Date;
  status: 'booked' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';
}

/** [K2] Inserta una cita directamente (sin pasar por la reserva) y devuelve su id. */
export async function seedAppointment(
  dataSource: DataSource,
  appointment: AppointmentSeed,
): Promise<string> {
  const end = new Date(appointment.start.getTime() + 30 * 60_000);
  const rows = await dataSource.query(
    `INSERT INTO scheduling.appointments
       (pet_id, client_id, vet_user_id, specialty_id, start_time, end_time, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [
      appointment.petId,
      appointment.clientId,
      appointment.vetUserId,
      appointment.specialtyId,
      appointment.start,
      end,
      appointment.status,
    ],
  );
  return rows[0].id as string;
}

export interface RatingSeed {
  appointmentId: string;
  clientId: string;
  stars: number;
  comment?: string | null;
  createdAt: Date;
}

/** [K2] Inserta una calificación con la fecha indicada (para probar filtros y orden). */
export async function seedRating(dataSource: DataSource, rating: RatingSeed): Promise<void> {
  await dataSource.query(
    `INSERT INTO scheduling.ratings (appointment_id, client_id, stars, comment, created_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [rating.appointmentId, rating.clientId, rating.stars, rating.comment ?? null, rating.createdAt],
  );
}

/** [K2] Calificaciones guardadas de una cita. */
export async function ratingsOf(
  dataSource: DataSource,
  appointmentId: string,
): Promise<Array<{ stars: number; comment: string | null; client_id: string }>> {
  return dataSource.query(
    `SELECT stars, comment, client_id FROM scheduling.ratings WHERE appointment_id = $1`,
    [appointmentId],
  );
}
