import { ServiceUnavailableException } from '@nestjs/common';
import { PetInfo, PetsLookup } from '../../src/modules/appointments/clients/pets.lookup';
import {
  RemindersClient,
  ScheduleReminderInput,
} from '../../src/modules/appointments/clients/reminders.client';
import { VetSummary } from '../../src/modules/schedules/clients/catalog.client';

/** Sustituye la consulta HTTP a clients-pets: las mascotas se registran en memoria. */
export class FakePetsLookup extends PetsLookup {
  private readonly pets = new Map<string, PetInfo>();

  add(pet: PetInfo): void {
    this.pets.set(pet.id, pet);
  }

  async findById(petId: string): Promise<PetInfo | null> {
    return this.pets.get(petId) ?? null;
  }
}

/** Sustituye a notifications-service: guarda las llamadas para poder comprobarlas. */
export class FakeRemindersClient extends RemindersClient {
  readonly scheduled: ScheduleReminderInput[] = [];
  readonly cancelled: string[] = [];

  async schedule(input: ScheduleReminderInput): Promise<boolean> {
    this.scheduled.push(input);
    return true;
  }

  async cancel(appointmentId: string): Promise<boolean> {
    this.cancelled.push(appointmentId);
    return true;
  }
}

/** Sustituye a clinic-catalog-service: veterinarios y especialidades en memoria. */
export class FakeCatalogClient {
  private readonly vets = new Map<string, VetSummary>();
  /** true simula que el catalogo no responde. */
  unavailable = false;

  add(vet: VetSummary): void {
    this.vets.set(vet.userId, vet);
  }

  async findVet(vetUserId: string): Promise<VetSummary | null> {
    if (this.unavailable) {
      throw new ServiceUnavailableException('El servicio de catálogo no está disponible.');
    }
    return this.vets.get(vetUserId) ?? null;
  }
}
