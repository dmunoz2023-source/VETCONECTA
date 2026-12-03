import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InternalKeyGuard } from '@app/shared/guards/internal-key.guard';
import { Appointment } from './entities/appointment.entity';
import { Rating } from './entities/rating.entity';
import { AuditLog } from './entities/audit-log.entity';
import { CatalogClient } from '../schedules/clients/catalog.client';
import { VetBlock } from '../schedules/entities/vet-block.entity';
import { VetSchedule } from '../schedules/entities/vet-schedule.entity';
import { VetBlocksRepository } from '../schedules/repositories/vet-blocks.repository';
import { VetSchedulesRepository } from '../schedules/repositories/vet-schedules.repository';
import { DayBlocksService } from '../schedules/services/day-blocks.service';
import { AvailabilityPort } from './availability/availability.port';
import { ComputedAvailabilityAdapter } from './availability/computed-availability.adapter';
import { AppointmentsRepository } from './repositories/appointments.repository';
import { RatingsRepository } from './repositories/ratings.repository';
import { AuditLogRepository } from './repositories/audit-log.repository';
import { AppointmentsService } from './services/appointments.service';
import { AppointmentsController } from './controllers/appointments.controller';
import { AppointmentsSummaryService } from './services/appointments-summary.service';
import { AppointmentsSummaryController } from './controllers/appointments-summary.controller';
import { InternalAppointmentsController } from '../../internal/internal-appointments.controller';
import { HttpPetsLookup, PetsLookup } from './clients/pets.lookup';
import { HttpRemindersClient, RemindersClient } from './clients/reminders.client';
import { AuditController } from './controllers/audit.controller';

/**
 * [A3][C3] Capa de datos (repositorios) mas el endpoint GET /v1/scheduling/appointments/me
 * (controller + service) que consume AppointmentsRepository.findByClient.
 * [G2] Reserva, cancelacion y cambio de estado de citas.
 * [F3] Ademas expone GET /internal/appointments (citas pasadas de una mascota).
 */
@Module({
  imports: [TypeOrmModule.forFeature([Appointment, Rating, AuditLog, VetSchedule, VetBlock]), HttpModule],
  controllers: [
    AppointmentsController,
    AppointmentsSummaryController,
    AuditController,
    InternalAppointmentsController,
  ],
  providers: [
    AppointmentsRepository,
    RatingsRepository,
    AuditLogRepository,
    AppointmentsService,
    AppointmentsSummaryService,
    InternalKeyGuard,
    { provide: PetsLookup, useClass: HttpPetsLookup },
    { provide: RemindersClient, useClass: HttpRemindersClient },
    { provide: AvailabilityPort, useClass: ComputedAvailabilityAdapter },
    // [FIX-G2] Piezas sin estado de G3 que usa el adaptador. Se registran aquí en vez de
    // importar SchedulesModule porque este ya importa AppointmentsModule (sería circular).
    CatalogClient,
    VetSchedulesRepository,
    VetBlocksRepository,
    DayBlocksService,
  ],
  exports: [AppointmentsRepository, RatingsRepository],
})
export class AppointmentsModule {}
